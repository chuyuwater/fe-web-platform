FROM dev.chuyuwater.cn:32003/cicd/node:24-slim AS builder

ENV CI=true
ARG BRANCH
WORKDIR /app
COPY . .
RUN pnpm install && pnpm build:${BRANCH}
FROM dev.chuyuwater.cn:32003/cicd/nginx:stable
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 443
CMD ["nginx", "-g", "daemon off;"]
