function extractModelName(text) {
  const modelUrlMatch = text.match(/\/models\/([a-zA-Z0-9._-]+)/i);
  if (modelUrlMatch?.[1]) {
    return modelUrlMatch[1].replace(/:.*$/, '');
  }
  const explicitModelMatch = text.match(/\(Model:\s*([a-zA-Z0-9._-]+)\)/i);
  if (explicitModelMatch?.[1]) {
    return explicitModelMatch[1];
  }
  return undefined;
}

function stripInfrastructureAndSecrets(text) {
  return (text || '')
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, '[redacted-key]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted-key]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{10,}/gi, '$1[redacted]')
    .replace(/([?&](?:api_?key|key|token|secret|password)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/((?:api_?key|secret|password|authorization)\s*[:=]\s*)["']?[^\s"',;}{]+["']?/gi, '$1[redacted]')
    .replace(/\s*Learn more at https?:\/\/[^\s)]+\.?/gi, '')
    .replace(/\s*at https?:\/\/[^\s)]+/gi, '')
    .replace(/\s*\(https?:\/\/[^\s)]+\)/g, '')
    .replace(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[^\s/?#:]+:\d{2,5})(?:\/[^\s)]*)?/gi, '[internal-service]')
    .replace(/https?:\/\/[^\s)]+/g, '')
    .replace(/(?:\[::1\]|::1)(?::\d{1,5})?/g, '[internal-service]')
    .replace(/\blocalhost(?::\d{1,5})?\b/gi, '[internal-service]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?\b/g, '[internal-host]')
    .replace(/\b(?!(?:T|t)\d{2}:)[a-zA-Z][a-zA-Z0-9._-]*[a-zA-Z][a-zA-Z0-9._-]*:\d{2,5}\b/g, '[internal-service]')
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:local|internal|corp|lan)\b(?::\d{1,5})?/gi, '[internal-host]')
    .replace(/[A-Z]:\\[^\s"')\]}]+/g, '[internal-path]')
    .replace(/(?:\/(?:Users|home|app|var|opt|srv|usr|tmp|root)\/[^\s"')\]}]+)/g, '[internal-path]');
}

function redactSensitiveParts(text) {
  return stripInfrastructureAndSecrets(text)
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeTechnicalLogForClient(text) {
  if (text === null || text === undefined) return '';
  const str = typeof text === 'string' ? text : JSON.stringify(text);
  return str
    .split(/\r?\n/)
    .map((line) => stripInfrastructureAndSecrets(line).replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .trim();
}

function formatDetailedCause(cleaned, rawText, fallback) {
  const model = extractModelName(rawText) || extractModelName(cleaned);
  const safe = redactSensitiveParts(cleaned);
  if (!safe || safe.length < 12) {
    return model ? `${fallback} (Model: ${model})` : fallback;
  }
  const withModel =
    model && !safe.toLowerCase().includes(model.toLowerCase()) ? `${safe} (Model: ${model})` : safe;
  return withModel.length > 260 ? `${withModel.slice(0, 257).trimEnd()}...` : withModel;
}

const ROOT_CAUSE_RULES = [
  {
    match: (lower) =>
      lower.includes('agent not assigned') ||
      lower.includes('no ai agent configured') ||
      lower.includes('ai agent configuration is invalid'),
    message: 'No valid AI agent is configured for this cabinet. Please assign an agent in cabinet settings.',
  },
  {
    match: (lower) => lower.includes('ai engine url'),
    message: 'AI Engine URL is not configured. Please check system AI configuration.',
  },
  {
    match: (lower, status) =>
      status === 429 ||
      lower.includes('quota') ||
      lower.includes('rate limit') ||
      lower.includes('resource_exhausted') ||
      lower.includes('too many requests'),
    message: (cleaned, rawText) => {
      const safe = redactSensitiveParts(cleaned);
      const low = safe.toLowerCase();
      const hasRichDetail =
        safe.length > 55 &&
        !low.includes('please check your ai plan') &&
        !low.includes('please check your api plan') &&
        !low.includes('429 resource_exhausted quota exceeded');
      if (hasRichDetail) {
        return formatDetailedCause(safe, rawText, 'AI API quota or rate limit exceeded.');
      }
      return 'AI API quota or rate limit exceeded. Please check your AI plan or billing and retry later.';
    },
  },
  {
    match: (lower, status) =>
      status === 401 ||
      status === 403 ||
      lower.includes('api key') ||
      lower.includes('apikey') ||
      lower.includes('api_key') ||
      lower.includes('invalid key') ||
      lower.includes('authentication') ||
      lower.includes('unauthorized') ||
      lower.includes('forbidden'),
    message: (cleaned, rawText) => {
      if (cleaned.toLowerCase().includes('expired')) {
        const model = extractModelName(rawText) || extractModelName(cleaned);
        return model
          ? `AI provider API key expired for model ${model}. Please renew your AI API key in credentials settings.`
          : 'AI provider API key expired. Please renew your AI API key in credentials settings.';
      }
      return 'AI authentication failed (invalid or missing API key). Please verify AI credentials.';
    },
  },
  {
    match: (lower, status) =>
      status === 402 ||
      lower.includes('payment required') ||
      lower.includes('prepayment credits') ||
      lower.includes('credits are depleted') ||
      lower.includes('insufficient balance') ||
      lower.includes('insufficient credits') ||
      lower.includes('billing'),
    message: (cleaned, rawText) =>
      formatDetailedCause(
        cleaned,
        rawText,
        'AI provider billing or subscription issue detected. Please check your AI account billing.',
      ),
  },
  {
    match: (lower, status) =>
      status === 413 ||
      lower.includes('too large') ||
      lower.includes('context window') ||
      lower.includes('token count exceeds') ||
      lower.includes('maximum context length') ||
      lower.includes('payload size') ||
      lower.includes('exceeds the maximum'),
    message: (cleaned, rawText) => {
      const safe = redactSensitiveParts(cleaned);
      if (/\d{4,}/.test(safe)) {
        return formatDetailedCause(
          safe,
          rawText,
          'Document exceeds the AI model size or token limit. Try splitting the file or uploading a smaller document.',
        );
      }
      return 'Document exceeds the AI model size or token limit. Try splitting the file or uploading a smaller document.';
    },
  },
  {
    match: (lower, status) =>
      status === 404 ||
      (lower.includes('chatflow') && lower.includes('not found')) ||
      (lower.includes('agent') && lower.includes('not found')),
    message: 'Configured AI agent was not found in the AI Engine. Please re-select the agent in cabinet settings.',
  },
  {
    match: (lower) =>
      lower.includes('model is required') ||
      lower.includes('not supported for generatecontent') ||
      (lower.includes('models/') && lower.includes('not found')) ||
      lower.includes('configured ai model is invalid') ||
      (lower.includes('configured ai model') && lower.includes('is invalid or unavailable')),
    message: (cleaned, rawText) => {
      const model = extractModelName(rawText) || extractModelName(cleaned);
      return model
        ? `Configured AI model "${model}" is invalid or unavailable. Please check the AI agent model settings.`
        : 'Configured AI model is invalid or unavailable. Please check the AI agent model settings.';
    },
  },
  {
    match: (lower) => lower.includes('safety') || lower.includes('prohibited_content') || lower.includes('recitation'),
    message: 'AI model blocked processing this document due to content safety filters.',
  },
  {
    match: (lower, status) =>
      status === 503 || lower.includes('overloaded') || lower.includes('high demand') || lower.includes('service unavailable'),
    message: 'AI service is temporarily overloaded. Please retry in a few moments.',
  },
  {
    match: (lower) => lower.startsWith('could not connect to the ai engine or the request timed out'),
    message: 'Could not connect to the AI Engine or the request timed out. Please verify the AI service is running and retry.',
  },
  {
    match: (lower) => lower.includes('econnrefused') || lower.includes('connection refused'),
    message: 'Could not connect to the AI Engine (connection refused). Please verify the AI service is running and reachable.',
  },
  {
    match: (lower) => lower.includes('enotfound'),
    message: 'AI Engine hostname could not be resolved (DNS error). Please check AI Engine URL configuration.',
  },
  {
    match: (lower, status) =>
      status === 504 ||
      lower.includes('etimedout') ||
      lower.includes('timed out') ||
      lower.includes('timeout') ||
      lower.includes('aborterror'),
    message: 'AI Engine request timed out before completion. Please check agent logs or retry.',
  },
  {
    match: (lower) =>
      lower.includes('econnreset') ||
      lower.includes('fetch failed') ||
      lower.includes('socket hang up') ||
      lower.includes('unable to connect'),
    message: 'Network connection to the AI Engine was interrupted. Please verify the AI service is running and retry.',
  },
  {
    match: (lower) => lower.includes('password') || lower.includes('encrypted'),
    message: 'Document is password-protected or encrypted and could not be unlocked for extraction.',
  },
  {
    match: (lower) =>
      lower.includes('invalid pdf') || lower.includes('corrupt') || lower.includes('file type') || lower.includes('unsupported'),
    message: 'Document file could not be read or uses an unsupported or corrupted format.',
  },
  {
    match: (lower) => lower.includes('maximum iteration limit'),
    message: 'AI agent exceeded maximum processing steps for this document.',
  },
];

/**
 * Formats raw AI Engine / HTTP 500 error logs into a clear, short root-cause message
 * for display in the cabinet AI Log modal and audit views (including legacy DB logs).
 */
export function formatAiFailureReason(rawLog) {
  if (!rawLog) return '';
  const rawText = typeof rawLog === 'string' ? rawLog.trim() : JSON.stringify(rawLog);
  if (!rawText) return '';

  let parsedStatus = null;
  let candidate = rawText;
  const statusPrefixMatch = rawText.match(/^AI Engine Error:\s*(\d{3})\s*/i);
  if (statusPrefixMatch) {
    parsedStatus = Number(statusPrefixMatch[1]);
  }

  const jsonStart = rawText.indexOf('{');
  const jsonEnd = rawText.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.statusCode === 'number') parsedStatus = parsed.statusCode;
        const inner =
          parsed.message ||
          parsed.error?.message ||
          (typeof parsed.error === 'string' ? parsed.error : '') ||
          parsed.detail;
        if (typeof inner === 'string' && inner.trim()) {
          candidate = inner.trim();
        }
      }
    } catch {
      // keep rawText fallback
    }
  }

  if (/<!doctype html|<html/i.test(candidate)) {
    const titleMatch = candidate.match(/<title>([^<]+)<\/title>/i);
    candidate = titleMatch?.[1]?.trim() || '';
  }

  const cleaned = candidate
    .replace(/^AI Engine Error:\s*\d+\s*/i, '')
    .replace(/^Error:\s*predictionsServices\.buildChatflow\s*-\s*/i, '')
    .replace(/^Error:\s*attachmentService\.createAttachment\s*-\s*/i, '')
    .replace(/^Error in Agent node:\s*/i, '')
    .replace(/^Error in LLM node:\s*/i, '')
    .replace(/^\[GoogleGenerativeAI Error\]:\s*Error fetching from https?:\/\/[^\s:]+(?::[^\s:]*)?:\s*/i, '')
    .replace(/\s*\(https?:\/\/[^\s)]+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = cleaned.toLowerCase();
  const matched = ROOT_CAUSE_RULES.find((rule) => rule.match(lower, parsedStatus));
  if (matched) {
    return typeof matched.message === 'function' ? matched.message(cleaned, rawText) : matched.message;
  }

  const isGeneric500 =
    !cleaned ||
    lower === 'an internal server error occurred. please try again later.' ||
    lower === 'an internal server error occurred.' ||
    lower === 'internal server error' ||
    lower === 'unknown background extraction error' ||
    /^request failed with status code 5\d\d$/i.test(cleaned) ||
    /^5\d\d\s*(internal server error|bad gateway|gateway timeout)?$/i.test(cleaned);

  if (isGeneric500) {
    if (parsedStatus === 502 || parsedStatus === 504) {
      return `AI Engine gateway error (HTTP ${parsedStatus}). Please verify the AI service is healthy and retry.`;
    }
    return parsedStatus
      ? `AI Engine encountered an internal error (HTTP ${parsedStatus}) while processing this document. Please retry or check AI agent configuration.`
      : 'AI Engine failed to process this document. Please retry or check AI agent configuration.';
  }

  if (lower.includes('500 internal server error') || lower.includes('internal error encountered')) {
    return 'AI model provider encountered a temporary server error. Please retry.';
  }

  const model = extractModelName(rawText);
  const safe = redactSensitiveParts(cleaned);
  const finalMsg = model && !safe.toLowerCase().includes(model.toLowerCase()) ? `${safe} (Model: ${model})` : safe;
  return finalMsg.length > 260 ? `${finalMsg.slice(0, 257).trimEnd()}...` : finalMsg;
}

const STRUCTURED_DISPLAY_RULES = [
  {
    match: (lower) => lower.includes('extraction blocked') || lower.includes('tamper'),
    title: 'Extraction Blocked',
    summary: 'Document integrity checks flagged potential tampering before AI extraction.',
    details: () => [],
    actions: [
      'Review the Security Findings above.',
      'Verify the original document with the sender.',
      'Upload an unmodified file and retry.',
    ],
  },
  {
    match: (lower) => lower.includes('connection refused') || lower.includes('econnrefused'),
    title: 'AI Engine Connection Failed',
    summary: 'Unable to connect to the AI Engine. The service may be stopped or unavailable.',
    details: () => [],
    actions: [
      'Ensure the AI Engine service is running.',
      'Verify the AI service configuration.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.startsWith('could not connect to the ai engine or the request timed out'),
    title: 'AI Engine Connection Timeout',
    summary: 'Unable to connect to the AI Engine or the request timed out before completion.',
    details: () => [],
    actions: [
      'Ensure the AI Engine service is running.',
      'Verify the AI service configuration.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('dns error') || lower.includes('enotfound'),
    title: 'AI Engine Host Not Found',
    summary: 'Unable to resolve the configured AI Engine service address.',
    details: () => [],
    actions: [
      'Verify AI service configuration.',
      'Check network connectivity.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('timed out') || lower.includes('etimedout') || lower.includes('timeout'),
    title: 'AI Engine Request Timed Out',
    summary: 'The AI Engine took too long to process this document and timed out.',
    details: () => [],
    actions: [
      'Check AI service logs for stalled tasks.',
      'Split very large PDFs if needed.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('network connection') || lower.includes('econnreset') || lower.includes('fetch failed'),
    title: 'AI Engine Network Interrupted',
    summary: 'The connection to the AI Engine dropped before extraction completed.',
    details: () => [],
    actions: [
      'Ensure the AI Engine remained running.',
      'Verify network stability.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) =>
      lower.includes('quota') ||
      lower.includes('rate limit') ||
      lower.includes('resource_exhausted') ||
      lower.includes('429'),
    title: 'AI API Quota Exceeded',
    summary: 'Requests exceeded the AI provider rate limit or usage quota.',
    details: (formatted) => [
      /quota or rate limit exceeded/i.test(formatted) ? 'HTTP 429 Quota / Rate Limit Exceeded' : formatted,
    ],
    actions: [
      'Wait for the rate-limit window to reset.',
      'Check quota limits in your AI provider dashboard.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) =>
      lower.includes('402') ||
      lower.includes('payment required') ||
      lower.includes('prepayment credits') ||
      lower.includes('credits are depleted') ||
      lower.includes('insufficient balance') ||
      lower.includes('insufficient credits') ||
      lower.includes('billing'),
    title: 'AI Provider Credits Depleted',
    summary: 'The AI provider rejected extraction because account credits are exhausted.',
    details: (formatted) => [formatted && formatted.length <= 160 ? formatted : '402 Payment Required: Prepayment credits depleted'],
    actions: [
      'Add prepayment credits in your AI provider console.',
      'Or switch the agent to a funded model.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) =>
      lower.includes('authentication failed') ||
      lower.includes('api key') ||
      lower.includes('unauthorized') ||
      lower.includes('expired'),
    title: 'AI Authentication Failed',
    summary: 'The AI provider rejected the configured API key or credentials.',
    details: (formatted) => [formatted.toLowerCase().includes('expired') ? 'API key expired' : 'Invalid or missing API key'],
    actions: [
      'Update or renew the API key in credentials settings.',
      'Confirm the agent workflow uses the updated key.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) =>
      lower.includes('no valid ai agent') ||
      lower.includes('agent not assigned') ||
      lower.includes('not found in the ai engine') ||
      lower.includes('agent is missing or invalid'),
    title: 'AI Agent Not Configured',
    summary: 'No valid AI agent is assigned or available for this cabinet.',
    details: () => [],
    actions: [
      'Open Cabinet Settings.',
      'Assign an active AI agent workflow.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('ai engine url is not configured'),
    title: 'AI Engine Not Configured',
    summary: 'System AI service configuration is incomplete.',
    details: () => [],
    actions: [
      'Configure the AI service settings.',
      'Restart the backend service.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('configured ai model') && lower.includes('invalid or unavailable'),
    title: 'Invalid AI Model Configured',
    summary: 'The model selected on the agent workflow is invalid or unsupported.',
    details: (formatted) => [formatted || 'Invalid or unavailable model configured'],
    actions: [
      'Open the workflow in Kodivian.',
      'Select a supported model on the LLM node.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('exceeds the ai model size') || lower.includes('token limit'),
    title: 'Document Too Large for Model',
    summary: 'The document exceeds the AI model context or payload size limit.',
    details: () => [],
    actions: [
      'Split the PDF into smaller files.',
      'Or use a model with a larger context window.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('overloaded') || lower.includes('temporary server error'),
    title: 'AI Service Temporarily Unavailable',
    summary: 'The AI model provider is overloaded or hit a temporary server error.',
    details: () => [],
    actions: [
      'Wait a few moments for service load to clear.',
      'Check provider status if the issue persists.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('password-protected') || lower.includes('encrypted'),
    title: 'Encrypted Document Cannot Be Read',
    summary: 'The uploaded document is password-protected or encrypted.',
    details: () => [],
    actions: [
      'Remove password protection from the file.',
      'Upload the unlocked copy.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('unsupported or corrupted'),
    title: 'Unsupported or Corrupted File',
    summary: 'The uploaded file format is corrupted or cannot be parsed.',
    details: () => [],
    actions: [
      'Verify the file opens cleanly locally.',
      'Re-export as standard PDF or image and re-upload.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('content safety'),
    title: 'Content Safety Block',
    summary: 'The AI model blocked processing due to content safety filters.',
    details: () => [],
    actions: [
      'Review the uploaded document contents.',
      'Adjust safety/model settings if appropriate.',
      'Retry extraction.',
    ],
  },
  {
    match: (lower) => lower.includes('maximum iteration limit'),
    title: 'Agent Iteration Limit Reached',
    summary: 'The AI agent exceeded the maximum allowed reasoning steps.',
    details: () => [],
    actions: [
      'Inspect workflow node loops in Kodivian.',
      'Simplify prompt or increase max iterations.',
      'Retry extraction.',
    ],
  },
];

/**
 * Fallback client formatter producing structured `{ title, summary, errorDetails, suggestedActions }`
 * matching backend `failureDetails` when viewing cached failures before `/ai-log` loads.
 */
export function formatStructuredFailureInfo(rawLog, parsedFraud, trace) {
  const formatted = formatAiFailureReason(parsedFraud?.message || rawLog);
  const combined = `${formatted} ${typeof rawLog === 'string' ? rawLog : ''}`.toLowerCase();
  const matched = STRUCTURED_DISPLAY_RULES.find((rule) => rule.match(combined));

  const modelMeta = trace?.model
    ? trace.provider
      ? `Model: ${trace.model} (${trace.provider})`
      : `Model: ${trace.model}`
    : '';

  if (matched) {
    const rawDetails = matched.details(formatted).map((d) => redactSensitiveParts(d)).filter(Boolean);
    const shouldIncludeModel = Boolean(
      modelMeta && /quota|credits|authentication|model|large|unavailable|safety|iteration|timed out/i.test(matched.title)
    );
    if (shouldIncludeModel) rawDetails.push(modelMeta);
    return {
      title: matched.title,
      summary: matched.summary,
      errorDetails: Array.from(new Set(rawDetails)).slice(0, 3),
      suggestedActions: matched.actions.slice(0, 3),
    };
  }

  return {
    title: 'AI Engine Processing Failed',
    summary: redactSensitiveParts(formatted) || 'The AI Engine failed to process this document without a detailed provider reason.',
    errorDetails: modelMeta ? [modelMeta] : [],
    suggestedActions: [
      'Verify the AI Engine and agent workflow are running.',
      'Check AI service logs for this document timestamp.',
      'Retry extraction.',
    ],
  };
}
