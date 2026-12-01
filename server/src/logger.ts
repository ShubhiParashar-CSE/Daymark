type LogFields = Record<string, unknown>;

function write(level: 'info' | 'warn' | 'error', event: string, fields: LogFields = {}) {
  const entry = JSON.stringify({ level, event, ...fields });
  if (level === 'error') {
    console.error(entry);
  } else if (level === 'warn') {
    console.warn(entry);
  } else {
    console.info(entry);
  }
}

export const logInfo = (event: string, fields?: LogFields) => write('info', event, fields);
export const logWarn = (event: string, fields?: LogFields) => write('warn', event, fields);
export const logError = (event: string, error: unknown, fields: LogFields = {}) => {
  const details = error instanceof Error
    ? { name: error.name, message: error.message, stack: error.stack }
    : { message: String(error) };
  write('error', event, { ...fields, error: details });
};