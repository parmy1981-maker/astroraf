// Zet de nieuwste foto's uit een album in een blogverhaal, bv.
// <div class="blog-photos" data-latest-from="maansverduistering">. Lukt dat
// niet, dan blijven de foto's staan die al in de pagina zitten.
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-latest-from]').forEach(async (box) => {
    const images = [...box.querySelectorAll('img')];
    try {
      const { data: albums, error: albumError } = await accountSupabase
        .from('albums')
        .select('id')
        .eq('slug', box.dataset.latestFrom);
      if (albumError) throw albumError;
      if (!albums?.length) return;

      // 'local:' zijn de foto's die al van bij de start in het project zitten.
      const { data: photos, error } = await accountSupabase
        .from('album_photos')
        .select('storage_path,caption_nl')
        .eq('album_id', albums[0].id)
        .not('storage_path', 'like', 'local:%')
        .order('created_at', { ascending: false })
        .limit(images.length);
      if (error) throw error;
      if (!photos || photos.length < images.length) return;

      photos.reverse().forEach((photo, i) => {
        images[i].src = accountSupabase.storage.from('album-photos').getPublicUrl(photo.storage_path).data.publicUrl;
        if (photo.caption_nl) images[i].alt = photo.caption_nl;
      });
    } catch (err) {
      console.error('AstroRaf: albumfoto\'s in de blog laden mislukt', err);
    }
  });
});
