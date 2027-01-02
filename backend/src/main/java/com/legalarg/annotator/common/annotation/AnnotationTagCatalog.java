package com.legalarg.annotator.common.annotation;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 指南 v1.2 标注标签与关系类型目录（008/009/014/015 共享口径）。
 *
 * <p>一级标签：非命题要素 IS/AS/SS/JG/JD/Non-O，命题要素 GM/SM/GF/SF；
 * GM 子类型 GM-L/I/U/M/O，SM 子类型 SM/SM-C（无 GM-C）；关系类型 S/A/J/M/I。</p>
 *
 * <p>指南当前以扁平 {@code tags_json} 保存标签体系。若指南声明了可识别的分组或代码
 * （如“非命题要素”“命题要素”“支持（S）”、一级标签/子类型/关系代码），则只允许其声明范围；
 * 若指南标签全部为自定义文本、无法识别任何分组，则回退到本目录全量标签，保持与既有指南兼容。</p>
 */
public final class AnnotationTagCatalog {

    public static final String NON_PROPOSITION_GROUP = "非命题要素";
    public static final String PROPOSITION_GROUP = "命题要素";

    public static final List<String> PRIMARY_TAGS =
            List.of("IS", "AS", "SS", "JG", "JD", "Non-O", "GM", "SM", "GF", "SF");
    public static final List<String> RELATION_KINDS = List.of("S", "A", "J", "M", "I");

    private static final Map<String, List<String>> SUB_TYPES = Map.of(
            "GM", List.of("GM-L", "GM-I", "GM-U", "GM-M", "GM-O"),
            "SM", List.of("SM", "SM-C"));

    private static final Map<String, String> TAG_GROUP = Map.ofEntries(
            Map.entry("IS", NON_PROPOSITION_GROUP),
            Map.entry("AS", NON_PROPOSITION_GROUP),
            Map.entry("SS", NON_PROPOSITION_GROUP),
            Map.entry("JG", NON_PROPOSITION_GROUP),
            Map.entry("JD", NON_PROPOSITION_GROUP),
            Map.entry("Non-O", NON_PROPOSITION_GROUP),
            Map.entry("GM", PROPOSITION_GROUP),
            Map.entry("SM", PROPOSITION_GROUP),
            Map.entry("GF", PROPOSITION_GROUP),
            Map.entry("SF", PROPOSITION_GROUP));

    private static final Map<String, String> RELATION_MARKER = Map.of(
            "S", "支持（S）",
            "A", "反对（A）",
            "J", "组合（J）",
            "M", "匹配（M）",
            "I", "同一（I）");

    private static final Map<String, String> RELATION_NAME = Map.of(
            "S", "支持",
            "A", "反对",
            "J", "组合",
            "M", "匹配",
            "I", "同一");

    private static final Set<String> ALL_SUB_TYPES = Set.of(
            "GM-L", "GM-I", "GM-U", "GM-M", "GM-O", "SM", "SM-C");

    private AnnotationTagCatalog() {
    }

    public static boolean isPrimaryTag(String tag) {
        return tag != null && PRIMARY_TAGS.contains(tag);
    }

    public static boolean requiresSubType(String primaryTag) {
        return SUB_TYPES.containsKey(primaryTag);
    }

    public static List<String> subTypesOf(String primaryTag) {
        return SUB_TYPES.getOrDefault(primaryTag, List.of());
    }

    public static boolean isValidSubType(String primaryTag, String subType) {
        return subType != null && subTypesOf(primaryTag).contains(subType);
    }

    public static boolean isRelationKind(String kind) {
        return kind != null && RELATION_KINDS.contains(kind);
    }

    public static String groupOf(String primaryTag) {
        return TAG_GROUP.get(primaryTag);
    }

    /** 指南标签中是否包含任何可识别的分组、标签代码或关系类型代码。 */
    public static boolean hasDeclaredTagSet(List<String> guideTags) {
        if (guideTags == null || guideTags.isEmpty()) {
            return false;
        }
        for (String raw : guideTags) {
            if (raw == null) {
                continue;
            }
            String tag = raw.trim();
            if (NON_PROPOSITION_GROUP.equals(tag) || PROPOSITION_GROUP.equals(tag)
                    || PRIMARY_TAGS.contains(tag) || ALL_SUB_TYPES.contains(tag)
                    || RELATION_KINDS.contains(tag) || RELATION_MARKER.containsValue(tag)
                    || RELATION_NAME.containsValue(tag)) {
                return true;
            }
        }
        return false;
    }

    public static boolean isTagAllowedByGuide(String primaryTag, List<String> guideTags) {
        if (!isPrimaryTag(primaryTag)) {
            return false;
        }
        if (!hasDeclaredTagSet(guideTags)) {
            return true;
        }
        Set<String> tags = trimmedSet(guideTags);
        return tags.contains(primaryTag) || tags.contains(TAG_GROUP.get(primaryTag));
    }

    public static boolean isRelationAllowedByGuide(String kind, List<String> guideTags) {
        if (!isRelationKind(kind)) {
            return false;
        }
        if (!hasDeclaredTagSet(guideTags)) {
            return true;
        }
        Set<String> tags = trimmedSet(guideTags);
        return tags.contains(kind) || tags.contains(RELATION_MARKER.get(kind))
                || tags.contains(RELATION_NAME.get(kind));
    }

    private static Set<String> trimmedSet(List<String> values) {
        Set<String> result = new HashSet<>();
        for (String value : values) {
            if (value != null) {
                result.add(value.trim());
            }
        }
        return result;
    }
}
