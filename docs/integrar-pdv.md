# Integrar um PDV

Qualquer sistema que chame uma API manda as vendas direto. O que só exporta relatório usa **Vendas → Importar planilha** (CSV).

1. No app, em **Vendas → Conectar PDV**, crie a conexão e copie o token. Ele aparece uma vez só.
2. No PDV, mande cada venda para `POST /api/v1/pdv/vendas`:

```bash
curl -X POST https://SEU-ENDERECO/api/v1/pdv/vendas \
  -H "Authorization: Bearer SEU_TOKEN" -H "Content-Type: application/json" \
  -d '{"numero":"1001","data":"2026-12-24","total":"159,90","loja":"Centro","vendedor":"Ana","pagamento":"pix"}'
```

| Campo | Obrigatório | Também aceita |
|---|---|---|
| `numero` | sim | `codigo`, `pedido`, `cupom`, `id` |
| `data` | sim | `emissao`, `date`; `24/12/2026` ou `2026-12-24` |
| `total` | sim | `valor`, `amount`; `159,90` ou `159.90` |
| `loja`, `vendedor` | não | o nome igual ao cadastrado no app |
| `cliente`, `cpf`, `pagamento` | não | cliente novo é cadastrado sozinho |

- Mandar o mesmo `numero` de novo **atualiza** a venda, nunca duplica.
- Para cancelar, mande de novo com `"situacao": "cancelada"`.
- Até 500 vendas por chamada, em lista. `GET /api/v1/pdv/situacao` confere o token.
