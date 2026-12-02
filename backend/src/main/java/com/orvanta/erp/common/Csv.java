package com.orvanta.erp.common;

import java.io.IOException;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.Function;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/** Tiny helper that turns rows into a downloadable CSV response. */
public final class Csv {
    private Csv() {
    }

    public static <T> ResponseEntity<byte[]> download(String filename, List<String> headers, List<T> rows,
                                                      Function<T, List<?>> mapper) {
        StringWriter out = new StringWriter();
        try (CSVPrinter printer = new CSVPrinter(out, CSVFormat.DEFAULT.builder().setHeader(headers.toArray(String[]::new)).get())) {
            for (T row : rows) {
                printer.printRecord(mapper.apply(row));
            }
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build().toString())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(("\uFEFF" + out).getBytes(StandardCharsets.UTF_8));
    }
}
