type ProjectCheck = "typecheck" | "tests" | "build" | "lint";

const SCRIPT_CHECKS: Partial<Record<string, ProjectCheck>> = {
  typecheck: "typecheck", test: "tests", build: "build", lint: "lint",
};

const EXECUTABLE_CHECKS: Partial<Record<string, ProjectCheck>> = {
  tsc: "typecheck", vitest: "tests", jest: "tests", pytest: "tests", mocha: "tests", ava: "tests", tap: "tests",
  webpack: "build", esbuild: "build", rollup: "build",
  eslint: "lint", biome: "lint", ruff: "lint", flake8: "lint", mypy: "lint", clippy: "lint",
};

export function unwrapActivityCommand(command: string): string {
  const wrapped = /^(?:(?:\/(?:usr\/)?bin\/)?(?:zsh|bash|sh|fish))\s+-[a-z]*c[a-z]*\s+([\s\S]+)$/i.exec(command.trim());
  if (!wrapped) return command.trim();
  const script = wrapped[1]!.trim();
  return /^(["'])/.test(script) && script.endsWith(script[0]!) ? script.slice(1, -1) : script;
}

export function activityProjectChecks(command: string): Set<ProjectCheck> {
  const checks = new Set<ProjectCheck>();
  // Delimiters inside quoted arguments belong to the argument. Only a known
  // executable or script in command position supplies a check label.
  const segments = unwrapActivityCommand(command).match(/(?:[^"'\\;&|\n]|\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*")+/g) ?? [];
  for (const segment of segments) {
    const withoutEnvironment = segment.trim().replace(/^(?:[A-Za-z_]\w*=(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s]+)\s+)*/, "");
    const words = withoutEnvironment.match(/"[^"]*"|'[^']*'|[^\s]+/g)?.map((word) => word.replace(/^(['"])(.*)\1$/, "$2")) ?? [];
    const [executable = "", subcommand = "", argument = ""] = words;
    const bin = executable.split(/[\\/]/).at(-1)?.toLowerCase() ?? "";
    let check: ProjectCheck | undefined;
    if (/^(?:pnpm|npm|yarn|bun)$/.test(bin)) {
      const script = subcommand === "run" || subcommand === "run-script" ? argument : subcommand;
      check = Object.hasOwn(SCRIPT_CHECKS, script) ? SCRIPT_CHECKS[script] : undefined;
      if (!check && script !== "run" && script !== "run-script") {
        const tool = subcommand === "exec" || subcommand === "dlx" ? argument : subcommand;
        check = Object.hasOwn(EXECUTABLE_CHECKS, tool) ? EXECUTABLE_CHECKS[tool] : undefined;
      }
    } else if (/^(?:npx|uv)$/.test(bin)) {
      const tool = subcommand === "run" ? argument : subcommand;
      check = Object.hasOwn(EXECUTABLE_CHECKS, tool) ? EXECUTABLE_CHECKS[tool] : undefined;
    } else if (Object.hasOwn(EXECUTABLE_CHECKS, bin)) {
      check = EXECUTABLE_CHECKS[bin];
    } else if (/^(?:go|cargo|swift|make|vite)$/.test(bin) && (subcommand === "test" || subcommand === "build")) {
      check = SCRIPT_CHECKS[subcommand];
    } else if (bin === "cargo" && subcommand === "clippy") {
      check = "lint";
    } else if (/^python3?$/.test(bin) && subcommand === "-m" && /^(?:unittest|pytest)$/.test(argument)) {
      check = "tests";
    }
    if (check) checks.add(check);
  }
  return checks;
}
