import { randomUUID } from "node:crypto";
import {
  Controller,
  Get,
  Header,
  HttpException,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import {
  ApiOkResponse,
  ApiProperty,
  ApiServiceUnavailableResponse,
} from "@nestjs/swagger";

export const DATABASE_PROBE = Symbol("DATABASE_PROBE");
export type DatabaseProbe = () => Promise<unknown>;

class Healthy {
  @ApiProperty({ type: String, enum: ["ok"] })
  readonly status = "ok";

  @ApiProperty({ type: String, format: "uuid" })
  readonly correlationId: string = randomUUID();
}

class Unavailable {
  @ApiProperty({ type: String, enum: ["unavailable"] })
  readonly status = "unavailable";

  @ApiProperty({ type: String, format: "uuid" })
  readonly correlationId: string = randomUUID();
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@Inject(DATABASE_PROBE) private readonly probe: DatabaseProbe) {}

  live(): Healthy {
    return new Healthy();
  }

  async ready(): Promise<Healthy> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Readiness deadline exceeded")),
          2200,
        );
      });
      await Promise.race([this.probe(), deadline]);
      return new Healthy();
    } catch {
      const body = new Unavailable();
      this.logger.warn(
        `PostgreSQL readiness failed correlationId=${body.correlationId}`,
      );
      throw new HttpException(body, 503);
    } finally {
      clearTimeout(timeout);
    }
  }
}

@Controller("health")
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get("live")
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: Healthy })
  live(): Healthy {
    return this.health.live();
  }

  @Get("ready")
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: Healthy })
  @ApiServiceUnavailableResponse({ type: Unavailable })
  ready(): Promise<Healthy> {
    return this.health.ready();
  }
}
