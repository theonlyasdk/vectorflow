import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { VectorFlowBridge } from './bridge.ts';
import { registerInspectAndPageTools } from './tools/inspectAndPageTools.ts';
import { registerNodeAndBatchTools } from './tools/nodeAndBatchTools.ts';
import { registerKitAndExportTools } from './tools/kitAndExportTools.ts';
import { registerSearchAndResourceTools } from './tools/searchAndResourceTools.ts';

export function createVectorFlowMcpServer(bridge: VectorFlowBridge): McpServer {
  const server = new McpServer({
    name: 'vectorflow',
    version: '1.1.0',
  });

  registerInspectAndPageTools(server, bridge);
  registerNodeAndBatchTools(server, bridge);
  registerKitAndExportTools(server, bridge);
  registerSearchAndResourceTools(server, bridge);

  return server;
}
