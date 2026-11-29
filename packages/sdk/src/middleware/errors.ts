import type { ErrorRequestHandler } from "express";
import { BridgeError, json } from "../http/workspace";

/** Final transport boundary; business errors are serialized by the API adapter. */
export const handleHttpError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const invalidUrl = error instanceof URIError;
  if (error instanceof BridgeError) {
    json(res, { error: error.code, message: error.message }, error.status);
    return;
  }
  json(
    res,
    {
      error: invalidUrl ? "invalid_request" : "server_error",
      message: invalidUrl ? "请求地址无效" : "服务暂时不可用，请稍后重试",
    },
    invalidUrl ? 400 : 500,
  );
};
