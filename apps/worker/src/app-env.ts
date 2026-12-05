import type { AuthUser } from "@hookrelay/shared";
import type { Env } from "./env";

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: AuthUser;
  };
};
