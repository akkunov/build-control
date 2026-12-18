import type { IncomingMessage, ServerResponse } from "node:http";
import { Body, Controller, Inject, Post, Req, Res } from "@nestjs/common";
import type { AdminHttp } from "./admin-http.js";

export const ADMIN_HTTP = Symbol("ADMIN_HTTP");

@Controller("admin-auth")
export class AdminController {
  constructor(@Inject(ADMIN_HTTP) private readonly admin: AdminHttp) {}

  @Post("login")
  login(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("login", req, res, body);
  }

  @Post("session")
  session(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("session", req, res, body);
  }

  @Post("directory")
  directory(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("directory", req, res, body);
  }

  @Post("create-user")
  createUser(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("create-user", req, res, body);
  }

  @Post("set-roles")
  setRoles(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("set-roles", req, res, body);
  }

  @Post("deactivate")
  deactivate(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("deactivate", req, res, body);
  }

  @Post("revoke-user")
  revokeUser(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("revoke-user", req, res, body);
  }

  @Post("issue-recovery")
  issueRecovery(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("issue-recovery", req, res, body);
  }

  @Post("redeem")
  redeem(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("redeem", req, res, body);
  }

  @Post("logout")
  logout(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.admin("logout", req, res, body);
  }
}
