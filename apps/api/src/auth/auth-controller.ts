import {
  consumptionQuery,
  consumptionCommand,
  consumptionPage,
  consumptionReceipt,
  allocationsQuery,
  allocationsCommand,
  allocationsPage,
  allocationsReceipt,
  supplierDirectoryQuery,
  supplierPage,
  supplierCommand,
  supplierReceipt,
  invoiceQuery,
  invoicePage,
  invoiceCommand,
  invoiceReceipt,
  transfersQuery,
  transfersCommand,
  transfersPage,
  transfersReceipt,
  reservationsQuery,
  reservationsCommand,
  reservationsPage,
  reservationsReceipt,
  requestsQuery,
  requestsCommand,
  requestsPage,
  requestsReceipt,
  planNeedsQuery,
  planNeedsPage,
  savePlanNeeds,
  planNeedsReceipt,
  replenishmentCommand,
  replenishmentReceipt,
  consolidatedQuery,
  consolidatedCommand,
  fulfillmentQuery,
  fulfillmentPage,
  trackingCommand,
  trackingReceipt,
  consolidatedPage,
  normsQuery,
  normsCommand,
  normsPage,
  normsReceipt,
  deliveryRequest,
  deliveryResponse,
  auditQuery,
  auditPage,
  reportsQuery,
  reportsPage,
  storageQuery,
  storageCommand,
  storagePage,
  storageReceipt,
  catalogQuery,
  libraryQuery,
  fillQuery,
  fillCommand,
  fillPreview,
  fillReceipt,
  libraryPage,
  catalogPage,
  catalogCommand,
  catalogReceipt,
  brigadeQuery,
  brigadePage,
  brigadeCommand,
  brigadeReceipt,
  planCommand,
  planQuery,
  workLibraryQuery,
  workLibraryPage,
  planReceipt,
  planPage,
} from "@build-control/contracts/access";
import { z } from "zod";
import {
  projectQuery,
  projectPage,
  projectCommand,
  receipt,
} from "../modules/projects/service.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { AuthHttp } from "./auth-http.js";
import {
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiProduces,
  ApiOkResponse,
  ApiResponse,
} from "@nestjs/swagger";
import schemas from "../modules/access/openapi.json" with { type: "json" };
import { applyDecorators } from "@nestjs/common";
function projectSchema(schema: z.ZodType) {
  const doc = z.toJSONSchema(schema, { target: "openapi-3.0" });
  return JSON.parse(JSON.stringify(doc));
}
const accessErrors = () =>
  applyDecorators(
    ...[401, 403, 404, 409, 422, 503].map((status) =>
      ApiResponse({ status, schema: schemas.commandFailure }),
    ),
  );
export const AUTH_HTTP = Symbol("AUTH_HTTP");

@Controller("auth")
export class AuthController {
  constructor(@Inject(AUTH_HTTP) private readonly auth: AuthHttp) {}

  @accessErrors()
  @ApiBody({ schema: projectSchema(consumptionQuery) })
  @ApiOkResponse({ schema: projectSchema(consumptionPage) })
  @Post("projects/consumption/query")
  consumption(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "consumption");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(consumptionCommand) })
  @ApiOkResponse({ schema: projectSchema(consumptionReceipt) })
  @Post("projects/consumption/command")
  consumptionCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "consumptionCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(allocationsQuery) })
  @ApiOkResponse({ schema: projectSchema(allocationsPage) })
  @Post("projects/allocations/query")
  allocations(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "allocations");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(allocationsCommand) })
  @ApiOkResponse({ schema: projectSchema(allocationsReceipt) })
  @Post("projects/allocations/command")
  allocationsCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "allocationsCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(transfersQuery) })
  @ApiOkResponse({ schema: projectSchema(transfersPage) })
  @Post("projects/transfers/query")
  transfers(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "transfers");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(transfersCommand) })
  @ApiOkResponse({ schema: projectSchema(transfersReceipt) })
  @Post("projects/transfers/command")
  transfersCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "transfersCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(reservationsQuery) })
  @ApiOkResponse({ schema: projectSchema(reservationsPage) })
  @Post("projects/reservations/query")
  reservations(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "reservations");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(reservationsCommand) })
  @ApiOkResponse({ schema: projectSchema(reservationsReceipt) })
  @Post("projects/reservations/command")
  reservationsCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "reservationsCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(requestsQuery) })
  @ApiOkResponse({ schema: projectSchema(requestsPage) })
  @Post("projects/requests/query")
  requests(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "requests");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(requestsCommand) })
  @ApiOkResponse({ schema: projectSchema(requestsReceipt) })
  @Post("projects/requests/command")
  requestsCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "requestsCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(planNeedsQuery) })
  @ApiOkResponse({ schema: projectSchema(planNeedsPage) })
  @Post("projects/norms/plan")
  planNeeds(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "planNeeds");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(savePlanNeeds) })
  @ApiOkResponse({ schema: projectSchema(planNeedsReceipt) })
  @Post("projects/norms/save-plan")
  planNeedsCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "planNeedsCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(replenishmentCommand) })
  @ApiOkResponse({ schema: projectSchema(replenishmentReceipt) })
  @Post("projects/norms/replenishment")
  replenishment(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "replenishment");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(consolidatedQuery) })
  @ApiOkResponse({ schema: projectSchema(consolidatedPage) })
  @Post("projects/norms/consolidated")
  consolidated(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "consolidated");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(consolidatedCommand) })
  @ApiOkResponse({ schema: projectSchema(replenishmentReceipt) })
  @Post("projects/norms/consolidated/command")
  consolidatedCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "consolidatedCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(supplierDirectoryQuery) })
  @ApiOkResponse({ schema: projectSchema(supplierPage) })
  @Post("projects/transfers/suppliers")
  suppliers(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "suppliers");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(supplierCommand) })
  @ApiOkResponse({ schema: projectSchema(supplierReceipt) })
  @Post("projects/transfers/suppliers/command")
  supplierCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "supplierCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(invoiceQuery) })
  @ApiOkResponse({ schema: projectSchema(invoicePage) })
  @Post("projects/transfers/invoices")
  invoices(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "invoices");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(invoiceCommand) })
  @ApiOkResponse({ schema: projectSchema(invoiceReceipt) })
  @Post("projects/transfers/invoices/receive")
  receiveInvoice(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "receiveInvoice");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(fulfillmentQuery) })
  @ApiOkResponse({ schema: projectSchema(fulfillmentPage) })
  @Post("projects/norms/fulfillment")
  fulfillment(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "fulfillment");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(trackingCommand) })
  @ApiOkResponse({ schema: projectSchema(trackingReceipt) })
  @Post("projects/norms/fulfillment/start")
  startTracking(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "startTracking");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(normsQuery) })
  @ApiOkResponse({ schema: projectSchema(normsPage) })
  @Post("projects/norms/query")
  norms(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "norms");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(normsCommand) })
  @ApiOkResponse({ schema: projectSchema(normsReceipt) })
  @Post("projects/norms/command")
  normsCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "normsCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(deliveryRequest) })
  @ApiOkResponse({ schema: projectSchema(deliveryResponse) })
  @Post("projects/delivery")
  delivery(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "delivery");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(auditQuery) })
  @ApiOkResponse({ schema: projectSchema(auditPage) })
  @Post("projects/audit/query")
  audit(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "audit");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(reportsQuery) })
  @ApiOkResponse({ schema: projectSchema(reportsPage) })
  @Post("projects/reports/query")
  reports(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "reports");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(storageQuery) })
  @ApiOkResponse({ schema: projectSchema(storagePage) })
  @Post("projects/storage/query")
  storage(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "storage");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(storageCommand) })
  @ApiOkResponse({ schema: projectSchema(storageReceipt) })
  @Post("projects/storage/command")
  storageCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "storageCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(libraryQuery) })
  @ApiOkResponse({ schema: projectSchema(libraryPage) })
  @Post("catalog/library")
  library(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "library");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(fillQuery) })
  @ApiOkResponse({ schema: projectSchema(fillPreview) })
  @Post("catalog/import/preview")
  previewFill(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "fillPreview");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(fillCommand) })
  @ApiOkResponse({ schema: projectSchema(fillReceipt) })
  @Post("catalog/import/apply")
  applyFill(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "fillCommand");
  }

  @accessErrors()
  @ApiBody({ schema: projectSchema(catalogQuery) })
  @ApiOkResponse({ schema: projectSchema(catalogPage) })
  @Post("catalog/query")
  catalog(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "catalog");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(catalogCommand) })
  @ApiOkResponse({ schema: projectSchema(catalogReceipt) })
  @Post("catalog/command")
  catalogCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "catalogCommand");
  }
  @accessErrors()
  @ApiConsumes("image/png", "image/jpeg", "application/pdf")
  @ApiBody({ schema: { type: "string", format: "binary" } })
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    schema: { type: "string", format: "uuid" },
  })
  @ApiHeader({
    name: "X-Content-SHA256",
    required: true,
    schema: { type: "string", pattern: "^[a-f0-9]{64}$" },
  })
  @ApiHeader({
    name: "Content-Length",
    required: true,
    schema: { type: "integer", minimum: 1 },
  })
  @ApiOkResponse({
    schema: {
      type: "object",
      required: ["id", "version", "state"],
      properties: {
        id: { type: "string", format: "uuid" },
        version: { type: "integer", enum: [1] },
        state: { type: "string", enum: ["available", "quarantined"] },
      },
    },
  })
  @Post("attachments/:tenantId/:kind/:parentId")
  uploadAttachment(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Param() path: unknown,
  ) {
    return this.auth.attachment(req, res, path, "upload");
  }

  @accessErrors()
  @ApiProduces("image/png", "image/jpeg", "application/pdf")
  @ApiOkResponse({ schema: { type: "string", format: "binary" } })
  @Get("attachments/:tenantId/:kind/:parentId/:attachmentId")
  downloadAttachment(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Param() path: unknown,
  ) {
    return this.auth.attachment(req, res, path, "download");
  }

  @accessErrors()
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
  @accessErrors()
  @ApiBody({ schema: schemas.powersRequest })
  @ApiOkResponse({ schema: schemas.powersResponse })
  @Post("access/powers")
  powers(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "powers");
  }
  @accessErrors()
  @ApiBody({ schema: schemas.auditRequest })
  @ApiOkResponse({ schema: schemas.auditResponse })
  @Post("access/journal")
  journal(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "journal");
  }
  @accessErrors()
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

  @accessErrors()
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

  @accessErrors()
  @ApiBody({ schema: projectSchema(projectQuery) })
  @ApiOkResponse({ schema: projectSchema(projectPage) })
  @Post("projects/query")
  projects(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "projects");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(projectCommand) })
  @ApiOkResponse({ schema: projectSchema(receipt) })
  @Post("projects/command")
  projectCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "projectCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(planQuery) })
  @ApiOkResponse({ schema: projectSchema(planPage) })
  @Post("projects/plans/query")
  plans(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "plans");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(workLibraryQuery) })
  @ApiOkResponse({ schema: projectSchema(workLibraryPage) })
  @Post("projects/plans/library")
  workLibrary(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "workLibrary");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(planCommand) })
  @ApiOkResponse({ schema: projectSchema(planReceipt) })
  @Post("projects/plans/command")
  planCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "planCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(brigadeCommand) })
  @ApiOkResponse({ schema: projectSchema(brigadeReceipt) })
  @Post("projects/brigades/command")
  brigadeCommand(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "brigadeCommand");
  }
  @accessErrors()
  @ApiBody({ schema: projectSchema(brigadeQuery) })
  @ApiOkResponse({ schema: projectSchema(brigadePage) })
  @Post("projects/brigades/query")
  brigadeQuery(
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
    @Body() body: unknown,
  ) {
    return this.auth.access(req, res, body, "brigadeQuery");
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
