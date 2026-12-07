package main

// Um terminal (pseudo-terminal) sem biblioteca de fora: /dev/ptmx, destrava,
// pergunta o número e abre o /dev/pts/N. É o que o "docker exec -t" faz por
// nós no PC; no celular, o agente faz sozinho.

import (
	"fmt"
	"os"
	"syscall"
	"unsafe"
)

func ioctl(fd uintptr, req uintptr, arg uintptr) error {
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, fd, req, arg); e != 0 {
		return e
	}
	return nil
}

func abrirPty() (mestre, escravo *os.File, err error) {
	mestre, err = os.OpenFile("/dev/ptmx", os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		return nil, nil, err
	}
	var zero int32
	if err = ioctl(mestre.Fd(), syscall.TIOCSPTLCK, uintptr(unsafe.Pointer(&zero))); err != nil {
		mestre.Close()
		return nil, nil, fmt.Errorf("destravando o terminal: %w", err)
	}
	var n uint32
	if err = ioctl(mestre.Fd(), syscall.TIOCGPTN, uintptr(unsafe.Pointer(&n))); err != nil {
		mestre.Close()
		return nil, nil, fmt.Errorf("número do terminal: %w", err)
	}
	escravo, err = os.OpenFile(fmt.Sprintf("/dev/pts/%d", n), os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		mestre.Close()
		return nil, nil, err
	}
	return mestre, escravo, nil
}

func tamanhoPty(f *os.File, cols, rows int) error {
	if cols <= 0 || rows <= 0 {
		return nil
	}
	ws := struct{ Row, Col, X, Y uint16 }{uint16(rows), uint16(cols), 0, 0}
	return ioctl(f.Fd(), syscall.TIOCSWINSZ, uintptr(unsafe.Pointer(&ws)))
}
