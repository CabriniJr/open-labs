# O serviço da loja, instrumentado "na mão": manda traces, métricas e logs em
# OTLP/HTTP (JSON) para o endpoint do /etc/loja/otel.env. A config é lida uma
# vez, quando ele nasce: mudou o arquivo, reinicie o emissor.
import json, os, random, sys, time, urllib.request

def ler_env(caminho="/etc/loja/otel.env"):
    env = {}
    for linha in open(caminho):
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            env[k.strip()] = v.strip().strip('"')
    return env

env = ler_env()
ENDPOINT = env.get("OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4318").rstrip("/")
SERVICO = env.get("OTEL_SERVICE_NAME") or "desconhecido"
SINAIS = [s.strip() for s in env.get("LOJA_SINAIS", "traces").split(",") if s.strip()]
LOG = open("/var/log/emissor.log", "a", buffering=1)

def agora(): return time.time_ns()
def hexid(n): return "".join(random.choice("0123456789abcdef") for _ in range(n))
def attr(k, v):
    if isinstance(v, bool): return {"key": k, "value": {"boolValue": v}}
    if isinstance(v, int): return {"key": k, "value": {"intValue": str(v)}}
    return {"key": k, "value": {"stringValue": str(v)}}
RECURSO = {"attributes": [attr("service.name", SERVICO), attr("service.version", "1.4.2")]}

def enviar(sinal, corpo):
    req = urllib.request.Request(f"{ENDPOINT}/v1/{sinal}", data=json.dumps(corpo).encode(), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=3) as r:
            return r.status
    except Exception as e:
        LOG.write(time.strftime("%H:%M:%S ") + f"falha ao enviar {sinal} para {ENDPOINT}: {e}\n")
        return None

def span(trace, nome, ini, dur_ms, kind, attrs, pai=None, erro=False):
    s = {"traceId": trace, "spanId": hexid(16), "name": nome, "kind": kind, "startTimeUnixNano": str(ini),
         "endTimeUnixNano": str(ini + dur_ms * 1_000_000), "attributes": [attr(k, v) for k, v in attrs.items()],
         "status": {"code": 2, "message": "cartão recusado"} if erro else {"code": 1}}
    if pai: s["parentSpanId"] = pai
    return s

pedidos = {"ok": 0, "erro": 0}
inicio = agora()
while True:
    t = agora()
    spans, logs = [], []
    # um checkout de verdade, com o pagamento filho (às vezes recusado)
    trace = hexid(32)
    erro = random.random() < 0.15
    cpf = f"{random.randint(100,999)}.{random.randint(100,999)}.{random.randint(100,999)}-{random.randint(10,99)}"
    raiz = span(trace, "POST /checkout", t, random.randint(80, 400), 2,
                {"http.route": "/checkout", "http.request.method": "POST", "url.full": f"https://loja.exemplo/checkout?token={hexid(12)}",
                 "cliente.cpf": cpf, "http.response.status_code": 500 if erro else 200}, erro=erro)
    spans += [raiz, span(trace, "pagamento.autorizar", t + 5_000_000, random.randint(40, 300), 3, {"pagamento.metodo": "cartao"}, pai=raiz["spanId"], erro=erro)]
    pedidos["erro" if erro else "ok"] += 1
    # o balanceador pergunta "está vivo?" quatro vezes por segundo
    for _ in range(4):
        spans.append(span(hexid(32), "GET /saude", t, 1, 2, {"http.route": "/saude", "http.request.method": "GET", "http.response.status_code": 200}))
    logs.append({"timeUnixNano": str(t), "severityNumber": 17 if erro else 9, "severityText": "ERROR" if erro else "INFO",
                 "body": {"stringValue": f"pagamento recusado cpf={cpf}" if erro else "pedido criado"}, "traceId": trace, "spanId": raiz["spanId"]})
    for _ in range(3):
        logs.append({"timeUnixNano": str(t), "severityNumber": 5, "severityText": "DEBUG", "body": {"stringValue": f"cache miss chave=produto:{random.randint(1,999)}"}})
    if "traces" in SINAIS:
        st = enviar("traces", {"resourceSpans": [{"resource": RECURSO, "scopeSpans": [{"scope": {"name": "loja.checkout"}, "spans": spans}]}]})
    if "logs" in SINAIS:
        enviar("logs", {"resourceLogs": [{"resource": RECURSO, "scopeLogs": [{"scope": {"name": "loja.checkout"}, "logRecords": logs}]}]})
    if "metrics" in SINAIS:
        pontos = [{"asInt": str(n), "startTimeUnixNano": str(inicio), "timeUnixNano": str(t), "attributes": [attr("status", k)]} for k, n in pedidos.items()]
        enviar("metrics", {"resourceMetrics": [{"resource": RECURSO, "scopeMetrics": [{"scope": {"name": "loja.checkout"}, "metrics": [
            {"name": "pedidos", "unit": "1", "description": "pedidos fechados", "sum": {"aggregationTemporality": 2, "isMonotonic": True, "dataPoints": pontos}}]}]}]})
    with open("/run/emissor.status", "w") as f:
        f.write(f"{SERVICO} -> {ENDPOINT} {SINAIS}\n")
    time.sleep(1)
