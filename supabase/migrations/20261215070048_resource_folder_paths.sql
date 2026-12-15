alter table public.resources
  add column if not exists folder_path text not null default '';

comment on column public.resources.folder_path is 'Display hierarchy imported from a document folder; never a storage authorization path.';

-- Folder imports use the project's global Storage file limit instead of a smaller bucket limit.
-- Keep the existing private bucket and its MIME restrictions, adding common office formats.
update storage.buckets
set file_size_limit = null,
    allowed_mime_types = case when allowed_mime_types is null then null else (
      select array_agg(distinct mime)
      from unnest(allowed_mime_types || array[
        'application/vnd.oasis.opendocument.text',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.oasis.opendocument.presentation',
        'application/rtf',
        'text/markdown'
      ]::text[]) as mime
    ) end
where id = 'partner-resources' and public = false;
