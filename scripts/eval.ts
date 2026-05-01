export {};

const args = Bun.argv.slice(2);

const proc = Bun.spawn(
  ["bun", "run", "eval", "--", ...args],
  {
    cwd: `${process.cwd()}/apps/server`,
    stdio: ["inherit", "inherit", "inherit"],
  },
);

const exitCode = await proc.exited;
process.exit(exitCode);
