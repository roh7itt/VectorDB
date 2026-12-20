FROM eclipse-temurin:21-jdk-jammy AS compile
WORKDIR /app
RUN mkdir build
ADD --checksum=sha256:dd0ce1b55a3ed2080cb70f9c655850cda86c206862310009dcb5e5c95265a5e0 https://repo.maven.apache.org/maven2/com/google/code/gson/gson/2.13.2/gson-2.13.2.jar build/gson.jar
ADD --checksum=sha256:c46608681692b3693914defb42fa3119ad7cb6146870581ece247e0ed5793fe8 https://repo.maven.apache.org/maven2/com/microsoft/onnxruntime/onnxruntime/1.20.0/onnxruntime-1.20.0.jar build/ort.jar
ADD --checksum=sha256:afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1 https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx build/model.onnx
ADD --checksum=sha256:07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3 https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/vocab.txt build/vocab.txt
COPY *.java ./
RUN javac -cp 'build/*' -d build *.java && chmod -R a+rX build
FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=compile /app/build ./build
COPY index.html demo.json ./
USER 10001
EXPOSE 8080
CMD ["java","-Xmx160m","-cp","build/*:build","Server"]
