import type { IncomingMessage, ServerResponse } from "node:http";
import { Body, Controller, Get, Inject, Post, Req, Res } from "@nestjs/common";
import type { AuthHttp } from "./auth-http.js";
import { ApiBody, ApiOkResponse } from "@nestjs/swagger";
import schemas from "../modules/access/openapi.json" with { type: "json" };
export const AUTH_HTTP = Symbol("AUTH_HTTP");

@Controller("auth")
export class AuthController {
  constructor(@Inject(AUTH_HTTP) private readonly auth: AuthHttp) {}

  @ApiBody({ schema: schemas.scopeRequest })
  @ApiOkResponse({ schema: schemas.scopeResponse })
  @Post("access/scopes")
  scopes(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "scopes");
  }
  @ApiBody({ schema: schemas.directoryRequest })
  @ApiOkResponse({ schema: schemas.directoryResponse })
  @Post("access/directory")
  directory(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "directory");
  }

  @ApiBody({ schema: schemas.assignmentSchema })
  @ApiOkResponse({ schema: schemas.revision })
  @Post("access/assignment")
  assignment(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "assignment");
  }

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
