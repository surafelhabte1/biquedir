import { Body, Controller, Header, Post } from "@nestjs/common";
import { CredentialSetupService } from "./credential-setup.service.js";

@Controller("api/credential-setup")
export class CredentialSetupController {
  private readonly service = new CredentialSetupService();

  @Post("otp/request")
  @Header("Cache-Control", "no-store")
  requestOtp(@Body() body: unknown) {
    return this.service.requestOtp(body);
  }

  @Post("otp/verify")
  @Header("Cache-Control", "no-store")
  verifyOtp(@Body() body: unknown) {
    return this.service.verifyOtp(body);
  }

  @Post("password")
  @Header("Cache-Control", "no-store")
  complete(@Body() body: unknown) {
    return this.service.complete(body);
  }
}
