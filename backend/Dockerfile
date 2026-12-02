# syntax=docker/dockerfile:1
# ---- build: Maven wrapper on JDK 25 (dependency layer cached separately from sources)
FROM eclipse-temurin:25-jdk-alpine AS build
WORKDIR /workspace
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q dependency:go-offline
COPY src/ src/
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q -DskipTests package \
 && mkdir -p /out && cp target/*.jar /out/app.jar

# ---- runtime: JRE only, non-root
FROM eclipse-temurin:25-jre-alpine AS runtime
RUN addgroup -S orvanta && adduser -S orvanta -G orvanta
WORKDIR /app
COPY --from=build --chown=orvanta:orvanta /out/app.jar app.jar
USER orvanta
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=12 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q '"status":"UP"' || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
