const parsePositiveIntId = (rawId) => {
  if (typeof rawId !== "string" || !/^\d+$/.test(rawId)) {
    return null;
  }

  const parsed = Number(rawId);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2147483647) {
    return null;
  }

  return parsed;
};

const handleSequelizeError = (res, error, fallbackMessage, options = {}) => {
  if (error.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      message: options.uniqueMessage || "Resource already exists",
    });
  }

  if (error.name === "SequelizeValidationError") {
    return res.status(400).json({
      message: error.errors.map((e) => e.message).join(", "),
    });
  }

  if (error.name === "SequelizeForeignKeyConstraintError") {
    return res.status(options.foreignKeyStatus || 400).json({
      message: options.foreignKeyMessage || "Invalid reference",
    });
  }

  console.error(fallbackMessage, error);

  return res.status(500).json({
    message: fallbackMessage,
    error: error.message,
  });
};

module.exports = { parsePositiveIntId, handleSequelizeError };
