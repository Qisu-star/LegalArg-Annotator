package com.legalarg.annotator.modules.export.application;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ExportStorageTest {

    @TempDir
    Path temporaryDirectory;

    @Test
    @DisplayName("012 受控存储只写入相对路径并可在消费后清理上传目录")
    void writesReadsAndCleansRelativePaths() {
        ExportStorage storage = new ExportStorage(temporaryDirectory.toString());
        byte[] upload = "upload".getBytes(StandardCharsets.UTF_8);
        byte[] artifact = "artifact".getBytes(StandardCharsets.UTF_8);

        String uploadPath = storage.writeUpload("UP1", "A1", upload);
        String artifactPath = storage.writeArtifact("E1", "result.json", artifact);

        assertTrue(uploadPath.startsWith("exports/uploads/UP1/"));
        assertTrue(artifactPath.startsWith("exports/artifacts/E1/"));
        assertTrue(storage.exists(uploadPath));
        assertArrayEquals(upload, storage.read(uploadPath));
        assertArrayEquals(artifact, storage.read(artifactPath));

        storage.deleteUploadDirectory("UP1");
        assertFalse(storage.exists(uploadPath));
        assertFalse(Files.exists(temporaryDirectory.resolve("exports/uploads/UP1")));
        assertTrue(storage.exists(artifactPath));
    }

    @Test
    @DisplayName("012 存储拒绝绝对路径与越出存储根目录的相对路径")
    void rejectsAbsoluteAndEscapingPaths() {
        ExportStorage storage = new ExportStorage(temporaryDirectory.toString());
        String absolute = temporaryDirectory.resolveSibling("outside.txt").toAbsolutePath().toString();

        assertThrows(IllegalArgumentException.class, () -> storage.read("../outside.txt"));
        assertThrows(IllegalArgumentException.class, () -> storage.exists("../outside.txt"));
        assertThrows(IllegalArgumentException.class, () -> storage.read(absolute));
        assertThrows(IllegalArgumentException.class, () -> storage.read("  "));
        assertFalse(storage.exists("  "));
    }
}
