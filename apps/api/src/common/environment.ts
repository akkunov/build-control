import { z } from "zod";

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
  API_HOST: z.string().min(1).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});

export type Environment = z.infer<typeof environmentSchema>;

export function readEnvironment(input: NodeJS.ProcessEnv): Environment {
  const parsed = environmentSchema.safeParse(input);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid environment variables: ${keys.join(", ")}`);
  }
  return parsed.data;
}
