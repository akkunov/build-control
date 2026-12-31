import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { manageAdminFactor, newFactorSecret } from "../auth/admin-factor.js";
import { bootstrapSystemAdmin } from "../auth/identity-lifecycle.js";
import { createDatabase } from "../common/database.js";

// An attended, private DBA terminal only. No credentials in argv or history.
async function main() {
  const [kind, ...extra] = process.argv.slice(2);
  const url = process.env.MIGRATION_DATABASE_URL;
  const factorKey = process.env.BC_ADMIN_MFA_KEY;
  if (
    !stdin.isTTY ||
    !stdout.isTTY ||
    !url ||
    !factorKey ||
    !/^[a-f0-9]{64}$/.test(factorKey) ||
    extra.length ||
    (kind !== "bootstrap" &&
      kind !== "enroll" &&
      kind !== "replace" &&
      kind !== "revoke")
  )
    throw new Error("Invalid operator configuration");
  const db = createDatabase(url);
  const terminal = createInterface({
    input: stdin,
    terminal: true,
    historySize: 0,
    output: new Writable({
      write(_chunk, _enc, done) {
        done();
      },
    }),
  });
  async function ask(prompt: string) {
    stdout.write(prompt + " ");
    const value = await terminal.question("");
    stdout.write("\n");
    return value;
  }
  try {
    stdout.write(
      "Закрытая консоль. Ввод скрыт. Сначала лично проверьте администратора и адрес почты.\n",
    );
    if ((await ask(`Введите ${kind} для подтверждения операции`)) !== kind)
      throw new Error();
    const email = (await ask("Электронная почта")).trim().toLowerCase();
    const password = await ask("Пароль администратора");
    if (kind === "bootstrap") {
      const displayName = await ask("Имя администратора");
      if (password !== (await ask("Повторите пароль"))) throw new Error();
      await bootstrapSystemAdmin(db.prisma, { email, password, displayName });
      stdout.write(
        "Учётная запись создана. Для входа привяжите приложение командой enroll.\n",
      );
    } else if (kind === "revoke") {
      await manageAdminFactor(db.prisma, email, password, { kind });
      stdout.write(
        "Устройство отвязано. Вход запрещён до следующей привязки.\n",
      );
    } else {
      const secret = newFactorSecret();
      stdout.write(
        `Введите ключ в приложение для BUILD CONTROL (TOTP, SHA-1, 6 цифр, 30 секунд)\n${secret}\n`,
      );
      const code = await ask("Текущий код из приложения");
      await manageAdminFactor(db.prisma, email, password, {
        kind,
        factorKey,
        secret,
        code,
      });
      stdout.write(
        "Приложение привязано. Для входа дождитесь следующего кода.\n",
      );
    }
  } finally {
    terminal.close();
    await db.close();
  }
}
main().catch(() => {
  console.error(
    "Операция не выполнена. Проверьте конфигурацию, учётную запись и код.",
  );
  process.exitCode = 1;
});
