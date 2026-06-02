```mermaid
flowchart TD
    PWA["PWA"] --> API["Brain HTTP API"]
    MCP["MCP-Compatible AI Tools"] --> BMCP["Brain MCP Server"]
    OC["OpenClaw Agent"] --> BMCP
    BMCP --> API
    API --> DB["Hosted Supabase"]
    API --> CACHE["Local Search Cache"]
    DB --> SYNC["Local Sync Worker"]
    SYNC --> CACHE
```