import workerHandler from "../../src/worker-handler.js";

export function onRequest({ request, env }) {
  return workerHandler.handleApiRequest(request, env);
}
