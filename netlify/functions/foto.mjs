import { getStore } from '@netlify/blobs';

// Solo se pueden generar estos platos: nadie puede enviar textos libres a tu cuenta de IA
const PLATOS = {
  bf_1: 'avena cremosa con fresas, frambuesas, arándanos y semillas de chía',
  bf_2: 'tostada integral de masa madre con aguacate machacado, huevo poché, sésamo y pipas',
  bf_3: 'yogur griego con mango en cubos, nueces y canela',
  lu_1: 'salmón a la plancha con quinoa tricolor, brócoli y aguacate',
  lu_2: 'pechuga de pollo a la plancha en láminas con arroz integral, brócoli y aguacate',
  lu_3: 'lentejas rojas guisadas con leche de coco, espinacas y arroz basmati',
  sn_1: 'gajos de manzana con un cuenco pequeño de crema de almendras',
  sn_2: 'batido verde en vaso de kéfir, plátano y espinacas',
  dn_1: 'filete de merluza al horno con espárragos verdes y calabacín en rodajas',
  dn_2: 'huevos revueltos con champiñones, calabacín y dados de tofu',
  dn_3: 'crema de calabaza y zanahoria con tofu dorado y pipas de calabaza',
};
const MODELO = 'gemini-3.1-flash-image';

export default async (req, context) => {
  const { id } = context.params;
  if (!Object.hasOwn(PLATOS, id)) return new Response('Plato desconocido', { status: 404 });
  const fotos = getStore({ name: 'fotos', consistency: 'strong' });

  if (req.method === 'GET') {
    const foto = await fotos.getWithMetadata(id, { type: 'arrayBuffer' });
    if (!foto) return new Response('Sin foto', { status: 404 });
    return new Response(foto.data, { headers: { 'Content-Type': foto.metadata.tipo, 'Cache-Control': 'no-cache' } });
  }
  if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 });

  const { ADMIN_KEY, GEMINI_API_KEY } = process.env;
  if (!ADMIN_KEY || req.headers.get('x-clave') !== ADMIN_KEY) return new Response('No autorizado', { status: 401 });

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Fotografía gastronómica realista de ${PLATOS[id]}. Plato de cerámica sobre mesa de madera, luz natural de ventana, sin texto. Muestra solo estos ingredientes.` }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '4:3' } },
    }),
  });
  if (!r.ok) {
    console.error(r.status, await r.text());
    return new Response(`El servicio de IA devolvió el error ${r.status}. Revisa la clave y la facturación.`, { status: 502 });
  }
  const datos = await r.json();
  const img = datos.candidates?.[0]?.content?.parts?.filter(p => p.inlineData && !p.thought).pop()?.inlineData;
  if (!img) return new Response('La IA no devolvió ninguna imagen. Inténtalo otra vez.', { status: 502 });

  await fotos.set(id, new Uint8Array(Buffer.from(img.data, 'base64')).buffer, { metadata: { tipo: img.mimeType } });
  return new Response('OK');
};

export const config = { path: '/api/foto/:id' };
