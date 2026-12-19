-- Ko Liggey : lien facultatif vers une vidéo publiée sur un réseau social, pour une actualité ou une réalisation
-- (migration 0013). Additive : une colonne facultative et une contrainte de format. Aucune ligne existante n'est modifiée.
-- Migration créée, non appliquée au projet distant. Le code qui lit ou écrit lien_video ne doit pas être déployé avant.

alter table public.annonces add column lien_video text;

-- Https uniquement, une adresse avec un chemin, sans espace, 500 caractères au plus, et jamais YouTube (réservé aux
-- formations). La règle de l'application (lib/lien-video.ts) est plus stricte ; la base refuse au moins ce qui suit.
alter table public.annonces
  add constraint annonces_lien_video_check
  check (
    lien_video is null
    or (
      char_length(lien_video) <= 500
      and lien_video ~ '^https://[a-z0-9.-]+\.[a-z]{2,}/[^[:space:]]+$'
      and lien_video !~ '^https://([a-z0-9-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)([/?#:]|$)'
    )
  );
