FROM alpine:3.19
RUN apk add --no-cache g++ libstdc++ musl-dev
RUN adduser -D -u 1000 user
USER user
WORKDIR /app
