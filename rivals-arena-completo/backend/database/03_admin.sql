-- ============================================================================
-- RIVALS ARENA - 03: PERMISSÃO DE ADMINISTRADOR
-- ----------------------------------------------------------------------------
-- Rode UMA vez no SQL Editor se você já tinha criado as tabelas com o 01 antigo.
-- (Quem rodar o 01_criar_tabelas.sql atualizado já ganha esta coluna e pode pular.)
-- Pode rodar mais de uma vez sem problema.
-- ============================================================================

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS admin BOOLEAN NOT NULL DEFAULT false;

-- Para transformar a SUA conta em administradora, troque SEU_NICK e rode:
--
--   UPDATE public.usuarios SET admin = true WHERE nick = 'SEU_NICK';
--
-- Para tirar a permissão:
--
--   UPDATE public.usuarios SET admin = false WHERE nick = 'SEU_NICK';
--
-- A permissão só pode ser concedida por aqui (SQL Editor) ou por outro admin no painel:
-- a API pública não consegue alterar essa coluna.
