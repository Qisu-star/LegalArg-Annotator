package com.legalarg.annotator.modules.export.domain;

import com.legalarg.annotator.common.api.ApiException;
import java.util.Locale;
import java.util.Set;
import org.springframework.http.HttpStatus;

/**
 * 012 导出格式/文件名规则。
 *
 * <p>文件名在服务端受控生成：禁止路径分隔符、控制字符与 Windows 非法字符；不允许路径穿越。
 * 自定义名称为基础名，服务端按最终产物类型补扩展名；基础名已经带同一扩展名时避免重复。</p>
 */
public final class ExportNaming {

    public static final String PNG = "PNG";
    public static final String JPG = "JPG";
    public static final String SVG = "SVG";
    public static final String XLSX = "XLSX";
    public static final String JSON = "JSON";
    public static final Set<String> IMAGE_FORMATS = Set.of(PNG, JPG, SVG);
    public static final Set<String> DATA_FORMATS = Set.of(XLSX, JSON);
    public static final Set<String> SUPPORTED = Set.of(PNG, JPG, SVG, XLSX, JSON);
    private static final String INVALID = "<>:\"/\\|?*";

    private ExportNaming() {
    }

    public static String normalizeFormat(String format) {
        String value = format == null ? "" : format.trim().toUpperCase(Locale.ROOT);
        if (!SUPPORTED.contains(value)) {
            throw validation("不支持的导出格式，仅支持 PNG、JPG、SVG、XLSX、JSON");
        }
        return value;
    }

    public static boolean isImage(String format) {
        return IMAGE_FORMATS.contains(format);
    }

    public static String mimeType(String format) {
        return switch (format) {
            case PNG -> "image/png";
            case JPG -> "image/jpeg";
            case SVG -> "image/svg+xml";
            case XLSX -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case JSON -> "application/json";
            default -> throw validation("不支持的导出格式");
        };
    }

    public static String extensionForArtifact(String format, int imageAssetCount) {
        if (PNG.equals(format)) {
            return "png";
        }
        if (JPG.equals(format)) {
            return "jpg";
        }
        if (SVG.equals(format)) {
            return "svg";
        }
        if (XLSX.equals(format)) {
            return "xlsx";
        }
        if (JSON.equals(format)) {
            return "json";
        }
        throw validation("不支持的导出格式");
    }

    public static String finalFileName(String format, String requestedName, String taskName, int imageAssetCount) {
        String extension = IMAGE_FORMATS.contains(format) && imageAssetCount > 1
                ? "zip" : extensionForArtifact(format, imageAssetCount);
        String base;
        if (requestedName == null || requestedName.isBlank()) {
            base = defaultBase(taskName);
        } else {
            base = validateCustomBase(requestedName);
            base = stripMatchingExtension(base, extension);
            if (format.equals(JPG) && base.toLowerCase(Locale.ROOT).endsWith(".jpeg")) {
                base = base.substring(0, base.length() - 5);
            }
            if (base.isBlank()) {
                base = defaultBase(taskName);
            }
        }
        return base + "." + extension;
    }

    public static String validateCustomBase(String requestedName) {
        String value = requestedName.trim();
        if (value.isEmpty()) {
            return value;
        }
        if (value.length() > 120) {
            throw validation("导出文件名不能超过 120 个字符");
        }
        if (".".equals(value) || "..".equals(value)) {
            throw validation("导出文件名不能为 . 或 ..");
        }
        if (value.endsWith(".") || value.endsWith(" ")) {
            throw validation("导出文件名不能以点或空格结尾");
        }
        for (int index = 0; index < value.length(); index++) {
            char ch = value.charAt(index);
            if (Character.isISOControl(ch) || INVALID.indexOf(ch) >= 0) {
                throw validation("导出文件名包含非法字符：不能包含路径分隔符、控制字符或 < > : \" | ? *");
            }
        }
        String upper = value.toUpperCase(Locale.ROOT);
        if (Set.of("CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6",
                "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7",
                "LPT8", "LPT9").contains(upper)) {
            throw validation("导出文件名不能使用系统保留名称");
        }
        return value;
    }

    public static String sanitizeUploadedName(String originalName) {
        String name = originalName == null ? "" : originalName;
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) {
            name = name.substring(slash + 1);
        }
        name = name.trim();
        StringBuilder builder = new StringBuilder();
        for (int index = 0; index < name.length(); index++) {
            char ch = name.charAt(index);
            if (Character.isISOControl(ch) || INVALID.indexOf(ch) >= 0) {
                builder.append('_');
            } else {
                builder.append(ch);
            }
        }
        String sanitized = builder.toString().trim();
        if (sanitized.isEmpty() || ".".equals(sanitized) || "..".equals(sanitized)) {
            return "diagram";
        }
        if (sanitized.length() > 180) {
            sanitized = sanitized.substring(0, 180);
        }
        return sanitized;
    }

    public static String defaultBase(String taskName) {
        String source = taskName == null ? "" : taskName.trim();
        StringBuilder builder = new StringBuilder();
        for (int index = 0; index < source.length(); index++) {
            char ch = source.charAt(index);
            if (Character.isISOControl(ch) || INVALID.indexOf(ch) >= 0) {
                builder.append('_');
            } else {
                builder.append(ch);
            }
        }
        String value = builder.toString().trim();
        if (value.isEmpty() || ".".equals(value) || "..".equals(value)) {
            return "annotation-result";
        }
        if (value.length() > 80) {
            value = value.substring(0, 80).trim();
        }
        return value;
    }

    private static String stripMatchingExtension(String base, String extension) {
        String suffix = "." + extension;
        if (base.toLowerCase(Locale.ROOT).endsWith(suffix.toLowerCase(Locale.ROOT))) {
            return base.substring(0, base.length() - suffix.length()).trim();
        }
        return base;
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }
}
