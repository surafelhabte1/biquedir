# NestJS modular-monolith API. Business rules remain owned by Platform, EDIR, EQUB and explicitly shared capabilities.

Credential setup uses the demo OTP `123456` when Twilio Verify credentials are absent. To send real SMS codes, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID` in the API environment; the service SID must belong to the configured Twilio account and have SMS enabled.
