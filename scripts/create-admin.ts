
import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import { prisma } from "../lib/prisma";

async function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Please run this script in an interactive terminal.");
  }

  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let value = "";

    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (data: Buffer) => {
      const key = data.toString("utf8");

      if (key === "\u0003") {
        cleanup();
        reject(new Error("Operation cancelled."));
        return;
      }

      if (key === "\r" || key === "\n") {
        cleanup();
        resolve(value);
        return;
      }

      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        stdout.write("\b \b");
        return;
      }

      if (key.length === 1 && key >= " ") {
        value += key;
        stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    const name = (await rl.question("Administrator name: ")).trim();
    const email = (await rl.question("Administrator email: "))
      .trim()
      .toLowerCase();

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please enter a valid name and email address.");
    }

    const existingAdmin = await prisma.admin.findUnique({
      where: { email },
    });

    if (existingAdmin) {
      throw new Error("An administrator with this email already exists.");
    }

    rl.close();

    const password = await askHidden("Create password (minimum 12 characters): ");

    if (password.length < 12) {
      throw new Error("Password must contain at least 12 characters.");
    }

    const confirmation = await askHidden("Confirm password: ");

    if (password !== confirmation) {
      throw new Error("Passwords do not match.");
    }

    const passwordHash = await hash(password, 12);

    const admin = await prisma.admin.create({
      data: {
        name,
        email,
        passwordHash,
      },
    });

    console.log("\nAdministrator created successfully!");
    console.log("Name:", admin.name);
    console.log("Email:", admin.email);
    console.log("ID:", admin.id);
  } finally {
    rl.close();
  }
}

main()
  .catch((error) => {
    console.error("\nError:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
