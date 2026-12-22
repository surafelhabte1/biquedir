import { Body, Controller, Header, Headers, Ip, Post } from "@nestjs/common";
import { limitAccountCheck } from "./account-check-limit.js";
import { CredentialSetupService } from "./credential-setup.service.js";

@Controller("api/credential-setup")
export class CredentialSetupController {
  private readonly service = new CredentialSetupService();

  @Post("account-check")
  @Header("Cache-Control", "no-store")
  accountCheck(@Body() body: unknown, @Ip() ip: string, @Headers("x-client-ip") clientIp?: string) {
    limitAccountCheck(ip, clientIp);
    return this.service.accountCheck(body);
  }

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
