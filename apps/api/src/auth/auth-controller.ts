import type { IncomingMessage, ServerResponse } from "node:http";
import { Body, Controller, Get, Inject, Post, Req, Res } from "@nestjs/common";
import type { AuthHttp } from "./auth-http.js";

export const AUTH_HTTP = Symbol("AUTH_HTTP");

@Controller("auth")
export class AuthController {
  constructor(@Inject(AUTH_HTTP) private readonly auth: AuthHttp) {}

  @Post("login")
  login(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.login(req, res, body);
  }

  @Get("session")
  session(@Req() req: IncomingMessage, @Res() res: ServerResponse) {
    return this.auth.session(req, res);
  }

  @Post("change-password")
  changePassword(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.changePassword(req, res, body);
  }

  @Post("revoke-all")
  revokeAll(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.revokeAll(req, res, body);
  }

  @Post("logout")
  logout(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.logout(req, res, body);
  }
}
