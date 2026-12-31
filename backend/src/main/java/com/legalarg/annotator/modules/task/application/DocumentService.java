package com.legalarg.annotator.modules.task.application;

import com.legalarg.annotator.common.api.ApiException;
import com.legalarg.annotator.common.security.CurrentUser;
import com.legalarg.annotator.modules.task.domain.DocumentExtractionException;
import com.legalarg.annotator.modules.task.domain.DocumentTextExtractor;
import com.legalarg.annotator.modules.task.domain.ReasoningRangeExtractor;
import com.legalarg.annotator.modules.task.dto.DocumentImportResponse;
import com.legalarg.annotator.modules.task.dto.ReasoningExtractionResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * 004 文书导入、全文抽取与裁判理由定位的应用服务。
 */
@Service
public class DocumentService {

    public DocumentImportResponse importFile(MultipartFile file, CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        if (file == null || file.isEmpty()) {
            throw validation("请上传文书文件");
        }
        DocumentTextExtractor.Extraction extraction;
        try {
            extraction = DocumentTextExtractor.extract(file.getBytes(), file.getOriginalFilename());
        } catch (DocumentExtractionException exception) {
            throw validation(exception.getMessage());
        } catch (IOException exception) {
            throw validation("文书文件无法读取");
        }
        if (extraction.fullText() == null || extraction.fullText().isBlank()) {
            throw validation("抽取结果为空，请确认文书内容");
        }
        return new DocumentImportResponse(
                extraction.fileName(),
                extraction.fileType(),
                extraction.fullText(),
                extraction.fullText().length());
    }

    public ReasoningExtractionResponse extractReasoning(String fullText, CurrentUser currentUser) {
        requireOrdinaryCaller(currentUser);
        if (fullText == null || fullText.isBlank()) {
            throw validation("文书全文不能为空");
        }
        try {
            ReasoningRangeExtractor.Result result = ReasoningRangeExtractor.extract(fullText);
            return new ReasoningExtractionResponse(
                    result.start(), result.end(), result.text(), result.warnings());
        } catch (IllegalArgumentException exception) {
            throw validation(exception.getMessage());
        }
    }

    private void requireOrdinaryCaller(CurrentUser currentUser) {
        if (currentUser == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "请先登录");
        }
        if (currentUser.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "系统管理员不可执行任务创建相关操作");
        }
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", message);
    }
}
