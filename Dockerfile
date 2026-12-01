# Etapa 1: compilar el frontend React
FROM node:22-alpine AS front
WORKDIR /front
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Etapa 2: backend Express + frontend compilado
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev \
 # Endurecimiento: npm solo se usa para instalar; se elimina de la imagen final (Trivy encontro
 # 1 vulnerabilidad critica y 10 altas en sus dependencias) y se actualizan los paquetes del sistema
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /root/.npm \
 && apk upgrade --no-cache
COPY src ./src
COPY --from=front /front/dist ./frontend/dist
# Carpeta de documentos subidos, escribible por el usuario sin privilegios
RUN mkdir -p /app/storage && chown node:node /app/storage
ENV PORT=3000
EXPOSE 3000
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
