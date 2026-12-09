# BUDEKA Studio

BUDEKA, 2D ve 3D iç mekân tasarımını, model kütüphanesini, Blender Cycles renderını ve merkezi proje arşivini aynı tarayıcı uygulamasında sunar. Web dağıtımı `budeka-studio-v3` dalındadır.

## Contabo VPS kurulumu

Komutları Contabo sunucusunda çalıştırın. Docker Engine, Docker Compose eklentisi ve Git gerekir. Özel depoyu kopyalamak için GitHub hesabınıza tanımlı erişimi kullanın. [Docker Engine ve Compose kurulumu](https://docs.docker.com/engine/install/ubuntu/)

```bash
git clone --branch budeka-studio-v3 https://github.com/sagiarvil/budeka.git budeka
cd budeka
bash deploy/vps.sh
```

Dağıtım varsayılan olarak [budeka.77.216.202.133.sslip.io](https://budeka.77.216.202.133.sslip.io/) adresini kullanır. Caddy bu alan adında HTTPS sertifikasını alır ve HTTP isteklerini HTTPS'ye yönlendirir. Alan adı VPS'yi göstermeli ve VPS üzerinde 80 ve 443 numaralı TCP bağlantı noktaları Caddy'ye açık olmalıdır. Başka bir alan adı için komutu `BUDEKA_DOMAIN=yeni-alan-adiniz bash deploy/vps.sh` biçiminde çalıştırın. Ardışık çalıştırmalarda aynı alan adını kullanın. [Caddy HTTPS koşulları](https://caddyserver.com/docs/automatic-https#overview)

Dağıtım, Studio imajını oluşturur ve kütüphanedeki 505 modeli doğrular. İlk seferde yaklaşık 1,55 GB model verisi sunucuya alınır. Yeniden çalıştırıldığında doğrulanmış dosyalar kullanılır. Dış kaynak aktarımı kesilirse aynı komut eksikleri tamamlar. Model doğrulaması bitince yeni servis başlatılır.

### Merkezi arşiv ve Cycles

İlk yönetici hesabını VPS üzerinde oluşturun. Komut uygulama parolasını terminalde etkileşimli olarak ister.

```bash
docker compose exec studio python3 backend/server.py --create-user admin --role admin
```

Tasarıma ve model kütüphanesine tarayıcıdan erişebilirsiniz. Merkezi arşiv ve sunucu üzerinde çalışan Cycles renderı için uygulama hesabınızla oturum açın. Projeler menüsündeki **Merkezi proje arşivi** kullanıcı ve proje yetkilerini uygular. Merkezde kaydedilen projeler ile model dosyaları `studio_data` biriminde, TLS sertifikaları `caddy_data` biriminde tutulur.

Sunucu bir seferde bir Cycles işi hesaplar. Diğer bir render sürüyorsa uygulama isteğinizi yeniden denemeniz için durumu gösterir. Blender CPU ile çalışır. Render süresi sahne, çözünürlük ve VPS kaynaklarına göre değişir.

### Kontrol ve güncelleme

```bash
curl -fsS https://budeka.77.216.202.133.sslip.io/api/health
docker compose ps
```

Sağlık denetimi çalışan Git sürümünü ve render motorunun bulunup bulunmadığını döndürür. HTTPS bekleniyorsa `docker compose logs caddy` çıktısı DNS ve sertifika durumunu gösterir.

Güncellemede proje klasöründe `git pull --ff-only` ve ardından `bash deploy/vps.sh` çalıştırın. Konteyner güncellemeleri adlandırılmış veri birimlerini kullanır.

## Yerel geliştirme

`python3 serve_budeka.py` yerel tasarım ortamını açar. Varlıkları da edinmek için `python3 serve_budeka.py --install-all-models` kullanın. Geliştirme ortamında Python, Node.js ve npm gerekir.
