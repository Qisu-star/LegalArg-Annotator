package com.legalarg.annotator.modules.export.application;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 导出/上传文件的受控本地存储；数据库只保存相对路径，下载与打包均经此解析，避免路径穿越。
 */
@Component
public class ExportStorage {

    private final Path root;

    public ExportStorage(@Value("${app.storage-root:./data}") String storageRoot) {
        this.root = Paths.get(storageRoot).toAbsolutePath().normalize();
    }

    public String writeUpload(String uploadId, String assetId, byte[] content) {
        String relative = "exports/uploads/" + uploadId + "/" + assetId;
        write(relative, content);
        return relative;
    }

    public String writeArtifact(String exportId, String fileName, byte[] content) {
        String relative = "exports/artifacts/" + exportId + "/" + fileName;
        write(relative, content);
        return relative;
    }

    public byte[] read(String relative) {
        Path path = resolve(relative);
        try {
            return Files.readAllBytes(path);
        } catch (IOException exception) {
            throw new UncheckedIOException("读取导出文件失败", exception);
        }
    }

    public boolean exists(String relative) {
        if (relative == null || relative.isBlank()) {
            return false;
        }
        return Files.isRegularFile(resolve(relative));
    }

    public void deleteUploadDirectory(String uploadId) {
        deleteRecursively("exports/uploads/" + uploadId);
    }

    private void write(String relative, byte[] content) {
        Path target = resolve(relative);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content);
        } catch (IOException exception) {
            throw new UncheckedIOException("写入导出文件失败", exception);
        }
    }

    private Path resolve(String relative) {
        if (relative == null || relative.isBlank()) {
            throw new IllegalArgumentException("文件路径不能为空");
        }
        Path rel = Paths.get(relative);
        if (rel.isAbsolute()) {
            throw new IllegalArgumentException("不允许绝对文件路径");
        }
        Path target = root.resolve(rel).normalize();
        if (!target.startsWith(root)) {
            throw new IllegalArgumentException("文件路径越出存储目录");
        }
        return target;
    }

    private void deleteRecursively(String relativeDir) {
        Path target = resolve(relativeDir);
        if (!Files.exists(target)) {
            return;
        }
        try (Stream<Path> paths = Files.walk(target)) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException exception) {
                    throw new UncheckedIOException("清理上传文件失败", exception);
                }
            });
        } catch (IOException exception) {
            throw new UncheckedIOException("清理上传文件失败", exception);
        }
    }
}
