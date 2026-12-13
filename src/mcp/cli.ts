#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { AutoBridge } from './bridge.ts';
import { createVectorFlowMcpServer } from './server.ts';

function parseArgs(argv: string[]) {
  let url: string | undefined;
  let file: string | undefined;
  let printConfig: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) {
      url = argv[++i];
    } else if (arg === '--file' && argv[i + 1]) {
      file = argv[++i];
    } else if (arg === '--print-config' && argv[i + 1]) {
      printConfig = argv[++i];
    }
  }
  return { url, file, printConfig };
}

function printInstallConfig(target: string, cliPath: string) {
  const normalizedPath = cliPath.replace(/\\/g, '/');
  if (target === 'opencode') {
    console.log(
      JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            vectorflow: {
              type: 'local',
              command: ['node', normalizedPath],
              enabled: true,
              environment: {
                VECTORFLOW_URL: 'http://localhost:3000',
              },
            },
          },
        },
        null,
        2
      )
    );
    return;
  }

  console.log(
    JSON.stringify(
      {
        mcpServers: {
          vectorflow: {
            command: 'node',
            args: [normalizedPath],
            env: {
              VECTORFLOW_URL: 'http://localhost:3000',
            },
          },
        },
      },
      null,
      2
    )
  );
}

async function main() {
  const { url, file, printConfig } = parseArgs(process.argv.slice(2));
  const currentFile = fileURLToPath(import.meta.url);

  if (printConfig) {
    const distCli = path.resolve(path.dirname(currentFile), '..', 'dist-mcp', 'cli.js');
    const targetCli = currentFile.endsWith('.js') ? currentFile : distCli;
    printInstallConfig(printConfig.toLowerCase(), targetCli);
    return;
  }

  const bridge = new AutoBridge({ serverUrl: url, filePath: file });
  const server = createVectorFlowMcpServer(bridge);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[vectorflow-mcp] Fatal error:', err);
  process.exit(1);
});
