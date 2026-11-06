// Direct app commands load .env but do not pass through run.mjs. Keep their
// local origins aligned with the repository development defaults.
process.env.API_PORT ||= '3002';
process.env.WEB_PORT ||= '4002';
process.env.API_ORIGIN ||= `http://localhost:${process.env.API_PORT}`;
process.env.WEB_ORIGIN ||= `http://localhost:${process.env.WEB_PORT}`;
