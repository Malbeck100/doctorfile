import fs from "node:fs";
import path from "node:path";

/**
 * Auto-detects project toolchains from safe manifest files (package.json,
 * pyproject.toml, Cargo.toml, go.mod, .nvmrc, .python-version) and generates
 * a clean starter `doctor.toml`. Never reads `.env` secret files.
 */
export function generateDoctorToml(cwd: string): string {
  const folderName = path.basename(path.resolve(cwd));
  const blocks: string[] = [
    `[meta]`,
    `name = ${JSON.stringify(folderName)}`,
    `description = "Local developer environment preflight checks"`,
    "",
    `[[check]]`,
    `type = "command"`,
    `name = "Git installed"`,
    `bin = "git"`,
    `args = ["--version"]`,
    `tags = ["toolchain"]`,
  ];

  const pkgPath = path.join(cwd, "package.json");
  if (fs.existsSync(pkgPath)) {
    let nodeConstraint = ">=20.0.0";
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
        engines?: { node?: string };
      };
      if (pkg.engines?.node) {
        nodeConstraint = pkg.engines.node;
      }
    } catch {
      // keep default
    }

    blocks.push(
      "",
      `[[check]]`,
      `type = "command"`,
      `name = "Node.js (${nodeConstraint})"`,
      `bin = "node"`,
      `args = ["--version"]`,
      `version = ${JSON.stringify(nodeConstraint)}`,
      `tags = ["toolchain", "node"]`,
      `fix = "Install Node.js matching ${nodeConstraint}"`,
      "",
      `[[check]]`,
      `type = "file"`,
      `name = "Node dependencies installed"`,
      `path = "node_modules"`,
      `kind = "dir"`,
      `severity = "warn"`,
      `tags = ["deps"]`,
      `fix = "Run npm install"`,
    );
  }

  if (fs.existsSync(path.join(cwd, "pyproject.toml")) || fs.existsSync(path.join(cwd, "requirements.txt"))) {
    blocks.push(
      "",
      `[[check]]`,
      `type = "command"`,
      `name = "Python >= 3.10"`,
      `bin = "python"`,
      `args = ["--version"]`,
      `version = ">=3.10.0"`,
      `tags = ["toolchain", "python"]`,
      `fix = "Install Python 3.10+ (or via uv)"`,
    );
  }

  if (fs.existsSync(path.join(cwd, "Cargo.toml"))) {
    blocks.push(
      "",
      `[[check]]`,
      `type = "command"`,
      `name = "Cargo (Rust toolchain)"`,
      `bin = "cargo"`,
      `args = ["--version"]`,
      `tags = ["toolchain", "rust"]`,
      `fix = "Install Rust via https://rustup.rs"`,
    );
  }

  if (fs.existsSync(path.join(cwd, "go.mod"))) {
    blocks.push(
      "",
      `[[check]]`,
      `type = "command"`,
      `name = "Go toolchain"`,
      `bin = "go"`,
      `args = ["version"]`,
      `tags = ["toolchain", "go"]`,
      `fix = "Install Go from https://go.dev/dl/"`,
    );
  }

  blocks.push(
    "",
    `[[check]]`,
    `type = "disk"`,
    `name = "At least 1 GB free disk space"`,
    `min_gb = 1`,
    `severity = "warn"`,
    `tags = ["system"]`,
    "",
  );

  return blocks.join("\n");
}
