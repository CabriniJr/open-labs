/* -*- c-set-style: "K&R"; c-basic-offset: 8 -*-
 *
 * port_map: each proot instance gets its own private port space.
 *
 * Several "Pods" of the SRE Journey run side by side on the same
 * loopback of an Android device, each one inside its own proot.  Two
 * of them asking for port 80 would collide, so this extension rewrites
 * every bind(2) on a port P != 0 to a free port X chosen by the tracer
 * and remembers P -> X:
 *
 *   - bind(P)             -> bind(X), and "P X" is appended to the
 *                            file named by $PROOT_PORTAS (the kubelet
 *                            reads it to reach the Pod from outside);
 *   - connect(lo:P)       -> connect(lo:X), when P is mapped (a process
 *                            talking to another one of the same Pod);
 *   - getsockname() == X  -> reports P, so the program still believes
 *                            it listens on the port it asked for.
 *
 * The map is shared by every tracee of this proot (one tracer per Pod),
 * hence it lives in static memory.  Enabled by "-p" when $PROOT_PORTAS
 * is set.
 */

#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <linux/net.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <errno.h>

#include "extension/extension.h"
#include "tracee/tracee.h"
#include "tracee/mem.h"
#include "tracee/reg.h"
#include "syscall/syscall.h"
#include "syscall/sysnum.h"
#include "cli/note.h"

#define MAX_PORTS 64

static struct { uint16_t asked, real; } map[MAX_PORTS];
static size_t map_size = 0;
static FILE *map_file = NULL;

static uint16_t real_port(uint16_t asked)
{
	size_t i;
	for (i = 0; i < map_size; i++)
		if (map[i].asked == asked)
			return map[i].real;
	return 0;
}

static uint16_t asked_port(uint16_t real)
{
	size_t i;
	for (i = 0; i < map_size; i++)
		if (map[i].real == real)
			return map[i].asked;
	return 0;
}

/* Ask the kernel for a free port of @family (the tracer binds port 0,
 * reads the port back and closes: the window for a race is tiny).  */
static uint16_t free_port(int family)
{
	struct sockaddr_storage ss;
	socklen_t len = sizeof(ss);
	uint16_t port = 0;
	int fd;

	fd = socket(family, SOCK_STREAM, 0);
	if (fd < 0)
		return 0;

	memset(&ss, 0, sizeof(ss));
	ss.ss_family = family;
	if (bind(fd, (struct sockaddr *) &ss,
		 family == AF_INET6 ? sizeof(struct sockaddr_in6) : sizeof(struct sockaddr_in)) == 0
	    && getsockname(fd, (struct sockaddr *) &ss, &len) == 0)
		port = ntohs(family == AF_INET6 ? ((struct sockaddr_in6 *) &ss)->sin6_port
				: ((struct sockaddr_in *) &ss)->sin_port);
	close(fd);
	return port;
}

static uint16_t map_port(uint16_t asked, int family)
{
	uint16_t real = real_port(asked);
	if (real != 0 || map_size == MAX_PORTS)
		return real;

	real = free_port(family);
	if (real == 0)
		return 0;

	map[map_size].asked = asked;
	map[map_size].real = real;
	map_size++;

	if (map_file != NULL) {
		fprintf(map_file, "%u %u\n", asked, real);
		fflush(map_file);
	}
	return real;
}

static uint16_t *port_of(struct sockaddr_storage *ss)
{
	switch (ss->ss_family) {
	case AF_INET:  return &((struct sockaddr_in *) ss)->sin_port;
	case AF_INET6: return &((struct sockaddr_in6 *) ss)->sin6_port;
	default:       return NULL;
	}
}

/* Loopback or "any" (connect to 0.0.0.0 reaches the loopback).  */
static bool is_local(const struct sockaddr_storage *ss)
{
	if (ss->ss_family == AF_INET) {
		uint32_t a = ntohl(((const struct sockaddr_in *) ss)->sin_addr.s_addr);
		return (a >> 24) == 127 || a == 0;
	}
	if (ss->ss_family == AF_INET6) {
		const struct in6_addr *a = &((const struct sockaddr_in6 *) ss)->sin6_addr;
		if (IN6_IS_ADDR_LOOPBACK(a) || IN6_IS_ADDR_UNSPECIFIED(a))
			return true;
		if (IN6_IS_ADDR_V4MAPPED(a))
			return a->s6_addr[12] == 127;
	}
	return false;
}

/* Rewrite the sockaddr of bind/connect.  The new address is copied to
 * the tracee's stack, the program's own buffer is left untouched.  */
static int rewrite_enter(Tracee *tracee, bool is_bind)
{
	struct sockaddr_storage ss;
	word_t addr = peek_reg(tracee, CURRENT, SYSARG_2);
	word_t size = peek_reg(tracee, CURRENT, SYSARG_3);
	uint16_t *port, real;

	if (addr == 0 || size < sizeof(struct sockaddr_in) || size > sizeof(ss))
		return 0;

	memset(&ss, 0, sizeof(ss));
	if (read_data(tracee, &ss, addr, size) < 0)
		return 0;

	port = port_of(&ss);
	if (port == NULL || *port == 0)
		return 0;
	if (ss.ss_family == AF_INET6 && size < sizeof(struct sockaddr_in6))
		return 0;

	if (is_bind)
		real = map_port(ntohs(*port), ss.ss_family);
	else
		real = is_local(&ss) ? real_port(ntohs(*port)) : 0;

	if (real == 0)
		return 0;

	*port = htons(real);
	return set_sysarg_data(tracee, &ss, size, SYSARG_2);
}

/* After a successful getsockname, report the asked port instead of
 * the real one.  */
static void rewrite_getsockname(Tracee *tracee)
{
	struct sockaddr_storage ss;
	word_t addr = peek_reg(tracee, ORIGINAL, SYSARG_2);
	word_t lenp = peek_reg(tracee, ORIGINAL, SYSARG_3);
	socklen_t len;
	uint16_t *port, asked;

	if ((int) peek_reg(tracee, CURRENT, SYSARG_RESULT) != 0 || addr == 0 || lenp == 0)
		return;
	if (read_data(tracee, &len, lenp, sizeof(len)) < 0)
		return;
	if (len < sizeof(struct sockaddr_in) || len > sizeof(ss))
		return;

	memset(&ss, 0, sizeof(ss));
	if (read_data(tracee, &ss, addr, len) < 0)
		return;

	port = port_of(&ss);
	if (port == NULL || (ss.ss_family == AF_INET6 && len < sizeof(struct sockaddr_in6)))
		return;

	asked = asked_port(ntohs(*port));
	if (asked == 0)
		return;

	*port = htons(asked);
	(void) write_data(tracee, addr, &ss, len);
}

int port_map_callback(Extension *extension, ExtensionEvent event,
		intptr_t data1 UNUSED, intptr_t data2 UNUSED)
{
	switch (event) {
	case INITIALIZATION: {
		static FilteredSysnum filtered_sysnums[] = {
			{ PR_bind,        0 },
			{ PR_connect,     0 },
			{ PR_getsockname, FILTER_SYSEXIT },
			FILTERED_SYSNUM_END
		};
		const char *path = getenv("PROOT_PORTAS");

		extension->filtered_sysnums = filtered_sysnums;
		if (path != NULL && path[0] != '\0' && map_file == NULL) {
			map_file = fopen(path, "w");
			if (map_file == NULL)
				note(NULL, WARNING, SYSTEM, "port_map: can't open %s", path);
		}
		return 0;
	}

	case INHERIT_PARENT:
		/* The map lives in static memory: nothing to copy.  */
		return 0;

	case SYSCALL_ENTER_END: {
		Tracee *tracee = TRACEE(extension);
		int status = (int) data1;

		if (status < 0)
			return 0;

		switch (get_sysnum(tracee, ORIGINAL)) {
		case PR_bind:
			return rewrite_enter(tracee, true);
		case PR_connect:
			return rewrite_enter(tracee, false);
		default:
			return 0;
		}
	}

	case SYSCALL_EXIT_END: {
		Tracee *tracee = TRACEE(extension);

		if (get_sysnum(tracee, ORIGINAL) == PR_getsockname)
			rewrite_getsockname(tracee);
		return 0;
	}

	default:
		return 0;
	}
}
