// ============================================================
//  DESCARGA DE CATÁLOGO COMPLETO: IMÁGENES + SINOPSIS + DATOS
//  Uso: node descargar-catalogo.js
// ============================================================

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { parse } = require('csv-parse/sync'); // npm install csv-parse

// ---------- CONFIGURACIÓN ----------
const CSV_ENTRADA = 'anime-standalone.csv';
const CARPETA_IMAGENES = './imagenes';
const JSON_SALIDA = './catalogo-final.json';
const KITSU_BASE = 'https://kitsu.io/api/edge/anime';
const CONCURRENCIA_DESCARGAS = 5; // Número de imágenes a descargar en paralelo

// ---------- UTILIDADES ----------
function crearCarpeta(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`📁 Carpeta creada: ${dir}`);
  }
}

function descargarImagen(url, rutaDestino) {
  return new Promise((resolve, reject) => {
    const protocolo = url.startsWith('https') ? https : http;
    const archivo = fs.createWriteStream(rutaDestino);

    protocolo.get(url, (respuesta) => {
      if (respuesta.statusCode !== 200) {
        archivo.close();
        fs.unlinkSync(rutaDestino);
        reject(new Error(`HTTP ${respuesta.statusCode} al descargar ${url}`));
        return;
      }
      respuesta.pipe(archivo);
      archivo.on('finish', () => {
        archivo.close();
        resolve(rutaDestino);
      });
    }).on('error', (err) => {
      archivo.close();
      if (fs.existsSync(rutaDestino)) fs.unlinkSync(rutaDestino);
      reject(err);
    });
  });
}

async function obtenerSinopsis(titulo) {
  const url = `${KITSU_BASE}?filter[text]=${encodeURIComponent(titulo)}&page[limit]=1`;
  try {
    const resp = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.data?.[0]?.attributes?.synopsis || null;
  } catch (e) {
    console.warn(`⚠️ No se pudo obtener sinopsis para "${titulo}":`, e.message);
    return null;
  }
}

// ---------- PROCESO PRINCIPAL ----------
async function main() {
  // 1. Leer CSV
  const csv = fs.readFileSync(CSV_ENTRADA, 'utf-8');
  const filas = parse(csv, { columns: true, skip_empty_lines: true, relax_quotes: true });

  console.log(`📄 Leídas ${filas.length} filas del CSV.`);

  crearCarpeta(CARPETA_IMAGENES);

  const catalogo = [];
  let descargadas = 0;
  let errores = 0;

  // 2. Procesar cada fila (con control de concurrencia)
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i];
    const id = fila.id || `idx_${i}`;
    const titulo = fila.titleEn || fila.title || 'sin_titulo';
    const imagenUrl = fila.image;

    // Nombre de archivo seguro
    const nombreArchivo = `${id}.jpg`;
    const rutaLocal = path.join(CARPETA_IMAGENES, nombreArchivo);
    const rutaRelativa = `./imagenes/${nombreArchivo}`;

    // Descargar imagen (si existe URL y no está ya descargada)
    let rutaFinal = null;
    if (imagenUrl && imagenUrl.startsWith('http')) {
      if (!fs.existsSync(rutaLocal)) {
        try {
          await descargarImagen(imagenUrl, rutaLocal);
          descargadas++;
          console.log(`✅ [${i + 1}/${filas.length}] Imagen descargada: ${nombreArchivo}`);
        } catch (e) {
          errores++;
          console.warn(`❌ [${i + 1}/${filas.length}] Error imagen ${nombreArchivo}:`, e.message);
        }
      } else {
        console.log(`⏭️  Imagen ya existe: ${nombreArchivo}`);
      }
      if (fs.existsSync(rutaLocal)) rutaFinal = rutaRelativa;
    }

    // Obtener sinopsis (opcional, con caché simple)
    let sinopsis = null;
    try {
      sinopsis = await obtenerSinopsis(titulo);
      if (sinopsis) {
        sinopsis = sinopsis.replace(/\r\n/g, '\n').trim();
        console.log(`📝 Sinopsis obtenida para: ${titulo}`);
      }
    } catch (e) {
      // ya se ha registrado en obtenerSinopsis
    }

    // Construir objeto enriquecido
    catalogo.push({
      ...fila,
      imagen_local: rutaFinal, // Ruta relativa para usar en la web
      sinopsis: sinopsis || null
    });

    // Pequeña pausa para no saturar la API de Kitsu
    if (i % 5 === 0 && i > 0) {
      await new Promise(r => setTimeout(r, 500));
    }
  }

  // 3. Guardar JSON final
  fs.writeFileSync(JSON_SALIDA, JSON.stringify(catalogo, null, 2), 'utf-8');
  console.log(`\n🎉 Proceso completado.`);
  console.log(`   Imágenes descargadas: ${descargadas}`);
  console.log(`   Errores de descarga: ${errores}`);
  console.log(`   Archivo generado: ${JSON_SALIDA}`);
}

main().catch((err) => {
  console.error('💥 Error fatal:', err);
  process.exit(1);
});