# 0004 — LLM local executado fora do Docker por padrão

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

O projeto usa um modelo de linguagem gratuito executado localmente. Para desempenho aceitável, o modelo precisa da GPU.

- O Docker Desktop no Windows só expõe GPUs **NVIDIA** aos containers.
- No macOS, containers não acessam a GPU Apple (Metal).
- Ambientes com GPU AMD ou integrada dependem da execução nativa no sistema operacional.

## Decisão

- Por padrão, o LLM roda **nativamente no host** (Ollama ou llama.cpp com Vulkan/ROCm/Metal/CUDA), expondo uma API compatível com OpenAI.
- O backend NestJS acessa o modelo por `LLM_BASE_URL` (padrão local: `http://localhost:11434/v1`; dentro do Docker: `http://host.docker.internal:11434/v1`).
- O Docker Compose oferece o perfil opcional `ai-cpu`, que sobe um servidor de inferência em CPU para quem não quiser instalar nada no host.
- O código depende apenas da interface `LlmClient`; trocar de servidor ou modelo é configuração.

## Alternativas consideradas

- **LLM dentro do Compose sempre** — sem GPU para AMD/Apple; lento demais em CPU com modelos de 7B+.
- **API em nuvem** — contraria a premissa de execução local e gratuita; pode ser adicionada no futuro como outra implementação de `LlmClient`.

## Consequências

- ✅ Usa a GPU disponível em qualquer sistema operacional.
- ✅ `docker compose up` continua leve; IA é opcional (RF14).
- ⚠️ Um passo extra opcional documentado no README para habilitar linguagem natural.
