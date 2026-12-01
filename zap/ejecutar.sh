#!/bin/sh
# Ejecuta ZAP en modo no grafico contra un servidor limpio. Uso: ./zap/ejecutar.sh base|completo
set -e
PLAN=${1:-base}
PUERTO=3100
ZAP=${ZAP:-/Applications/ZAP.app/Contents/Java/zap.sh}
lsof -ti:$PUERTO | xargs kill 2>/dev/null || true
sleep 1
PORT=$PUERTO JWT_SECRET=$(openssl rand -hex 32) DOCS_KEY=$(openssl rand -hex 32) node src/server.js > /dev/null 2>&1 &
SRV=$!
for i in $(seq 1 60); do curl -sf http://127.0.0.1:$PUERTO/api/health >/dev/null && break; sleep 0.5; done
export ZAP_BASE=http://127.0.0.1:$PUERTO
export ZAP_SALIDA="$(pwd)/evidencia/zap"
mkdir -p "$ZAP_SALIDA"
eval "$(node zap/preparar.js $ZAP_BASE)"
INICIO=$(date +%s)
"$ZAP" -cmd -dir "${ZAP_HOME:-$HOME/.zap-tramoya}" -port 8099 -autorun "$(pwd)/zap/$PLAN.yaml" > "$ZAP_SALIDA/zap_$PLAN.txt" 2>&1 || echo "ZAP termino con codigo $?" >> "$ZAP_SALIDA/zap_$PLAN.txt"
echo "Duracion: $(( $(date +%s) - INICIO )) s" >> "$ZAP_SALIDA/zap_$PLAN.txt"
kill $SRV
tail -5 "$ZAP_SALIDA/zap_$PLAN.txt"
