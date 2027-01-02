package com.legalarg.annotator.common.idempotency;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * D-03 请求幂等公共能力：仅 006 提交、010 开始/确认、012 导出、015 学生提交使用。
 * 同一用户、同一操作、同一 requestId 在 5 分钟内重放返回首次成功结果。
 */
@Service
public class IdempotencyService {

    private static final int IDEMPOTENCY_MINUTES = 5;

    private final RequestIdempotencyRepository repository;
    private final ObjectMapper objectMapper;

    public IdempotencyService(RequestIdempotencyRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public Optional<RequestIdempotency> findUsable(
            String userId, String operation, String requestId, LocalDateTime now) {
        RequestIdempotency record = repository.selectOne(Wrappers.<RequestIdempotency>lambdaQuery()
                .eq(RequestIdempotency::getUserId, userId)
                .eq(RequestIdempotency::getOperation, operation)
                .eq(RequestIdempotency::getRequestId, requestId));
        if (record != null && record.getExpiresAt() != null && record.getExpiresAt().isAfter(now)) {
            return Optional.of(record);
        }
        if (record != null) {
            repository.deleteById(record.getId());
        }
        return Optional.empty();
    }

    public void save(
            String userId, String operation, String requestId, Object response, LocalDateTime now) {
        try {
            RequestIdempotency record = new RequestIdempotency();
            record.setId(UlidCreator.getUlid().toString().toUpperCase());
            record.setUserId(userId);
            record.setOperation(operation);
            record.setRequestId(requestId);
            record.setResponseJson(objectMapper.writeValueAsString(response));
            record.setCreatedAt(now);
            record.setExpiresAt(now.plusMinutes(IDEMPOTENCY_MINUTES));
            repository.insert(record);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("幂等响应无法序列化", exception);
        }
    }

    public <T> T replay(RequestIdempotency record, Class<T> type) {
        try {
            return objectMapper.readValue(record.getResponseJson(), type);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("幂等响应无法解析", exception);
        }
    }
}
