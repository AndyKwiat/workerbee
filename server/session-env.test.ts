import { expect, test } from "bun:test";
import { sessionEnv } from "./session-env";

test("drops workerbee's own runtime settings and keeps the rest", () => {
  const env = sessionEnv(
    {
      PORT: "9100", DATA_DIR: "/d", STATIC_DIR: "/s", APP_NAME: "workerbee",
      WB_ALLOWED_EMAILS: "x", WB_PROJECTS_DIR: "/p",
      HOME: "/h", PATH: "/bin", GH_TOKEN: "t", RADIFY_URL: "u", UNSET: undefined,
    },
    { CLAUDE_CODE_ENTRYPOINT: "sdk-ts-workerbee" },
  );
  expect(env).toEqual({ HOME: "/h", PATH: "/bin", GH_TOKEN: "t", RADIFY_URL: "u", CLAUDE_CODE_ENTRYPOINT: "sdk-ts-workerbee" });
});
