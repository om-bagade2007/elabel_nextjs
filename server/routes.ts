import type { Express, Request, Response } from 'express';
import express from 'express';
import { createServer, type Server } from 'http';
import { storage } from './storage';
import {
  insertProductSchema,
  insertIngredientSchema,
  importProductSchema,
  insertScanSchema,
} from '@shared/schema';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as XLSX from 'xlsx';
import { ZodError } from 'zod';
import { getAuthenticatedUserId, requireAuth } from './supabase-auth';
import {
  createImageSaver,
  exportProductsCsv,
  exportProductsXlsx,
  extractMappedRow,
  extractWorkbookImagesAndSheetIngredients,
  importProductImage,
  parseRowIngredientsInput,
} from './product-excel';

// Create uploads directory if it doesn't exist
const uploadsDir = process.env.VERCEL ? path.join('/tmp', 'uploads') : path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (err) { console.warn(err); }
}

// Configure multer for Excel file uploads
const uploadExcel = multer({
  storage: multer.memoryStorage(),
  fileFilter: function (req, file, cb) {
    console.log('Uploaded file mimetype:', file.mimetype);
    console.log('Original filename:', file.originalname);

    const allowedMimes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'text/plain',
      'application/csv',
      'application/octet-stream', // Allow this and check file extension
    ];

    const allowedExtensions = ['.xlsx', '.xls', '.csv'];
    const fileExtension = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));

    if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Not an Excel/CSV file! Received: ${file.mimetype} with extension ${fileExtension}. Please upload only Excel or CSV files.`,
        ),
      );
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

const uploadBlob = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Please upload an image file.'));
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

export function getRequestBaseUrl(req: express.Request): string {
  const clientBase = (req.body as any)?.baseUrl;
  if (typeof clientBase === 'string' && clientBase.trim()) {
    return clientBase.trim().replace(/\/$/, '');
  }
  const origin = req.headers.origin || req.headers.referer;
  if (origin && typeof origin === 'string') {
    try {
      const u = new URL(origin);
      return `${u.protocol}//${u.host}`;
    } catch {}
  }
  if (process.env.BASE_URL) {
    return process.env.BASE_URL.replace(/\/$/, '');
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '');
  }
  return 'https://wine-label-management-system.onrender.com';
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Serve uploaded files statically
  app.use('/uploads', express.static(uploadsDir));

  // Configuration endpoint
  app.get('/api/config', (req, res) => {
    res.json({
      supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
      // Render sets RENDER_EXTERNAL_URL to the service's public https URL
      publicUrl: process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL,
    });
  });

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  // Geolocation detection and geocoding helper endpoints
  app.get('/api/geolocation/detect', async (req, res) => {
    try {
      let ip = req.headers['x-forwarded-for'];
      if (Array.isArray(ip)) ip = ip[0];
      if (typeof ip === 'string' && ip.includes(',')) ip = ip.split(',')[0].trim();

      const isLocal =
        !ip ||
        ip === '::1' ||
        ip === '127.0.0.1' ||
        ip.startsWith('192.168.') ||
        ip.startsWith('10.');

      const ipQueryUrl = isLocal
        ? 'https://ipwho.is/'
        : `https://ipwho.is/${encodeURIComponent(ip as string)}`;

      try {
        const geoRes = await fetch(ipQueryUrl, { signal: AbortSignal.timeout(6000) });
        const data = await geoRes.json();

        if (data && data.success !== false && (data.latitude || data.city)) {
          return res.json({
            success: true,
            latitude: data.latitude != null ? String(data.latitude) : '',
            longitude: data.longitude != null ? String(data.longitude) : '',
            city: data.city || '',
            state: data.region || '',
            country: data.country || '',
            postalCode: data.postal || '',
            address: [data.city, data.region, data.country].filter(Boolean).join(', '),
            locationName: data.city ? `${data.city} Facility` : '',
            source: 'ip',
          });
        }
      } catch (e) {
        console.warn('ipwho.is failed, trying ipapi.co fallback:', e);
      }

      // Fallback: ipapi.co
      const fallbackRes = await fetch('https://ipapi.co/json/', {
        signal: AbortSignal.timeout(6000),
      });
      if (fallbackRes.ok) {
        const fbData = await fallbackRes.json();
        return res.json({
          success: true,
          latitude: fbData.latitude != null ? String(fbData.latitude) : '',
          longitude: fbData.longitude != null ? String(fbData.longitude) : '',
          city: fbData.city || '',
          state: fbData.region || '',
          country: fbData.country_name || fbData.country || '',
          postalCode: fbData.postal || '',
          address: [fbData.city, fbData.region, fbData.country_name].filter(Boolean).join(', '),
          locationName: fbData.city ? `${fbData.city} Facility` : '',
          source: 'ip',
        });
      }

      return res.status(404).json({ success: false, error: 'Could not determine location from IP' });
    } catch (err: any) {
      console.error('Geo detect error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Geolocation detection failed' });
    }
  });

  function formatNominatimResult(data: any, latFallback: string, lonFallback: string) {
    const addr = data?.address || {};
    const city = addr.city || addr.town || addr.village || addr.municipality || '';
    const state = addr.state || addr.region || addr.county || '';
    const country = addr.country || '';
    const postalCode = addr.postcode || '';
    const road = addr.road || addr.street || addr.pedestrian || '';
    const houseNumber = addr.house_number || '';
    // European street convention: house number + street, postal code + city
    const street = [houseNumber, road].filter(Boolean).join(' ');
    const cityLine = [postalCode, city].filter(Boolean).join(' ');
    const formattedAddress =
      [street, cityLine, state, country].filter(Boolean).join(', ') || data?.display_name || '';
    const locationName =
      addr.winery ||
      addr.amenity ||
      addr.building ||
      data?.name ||
      (city ? `${city} Winery / Production Site` : '');

    return {
      latitude: data?.lat != null ? String(data.lat) : latFallback,
      longitude: data?.lon != null ? String(data.lon) : lonFallback,
      displayName: data?.display_name || formattedAddress,
      locationName,
      address: formattedAddress,
      city,
      state,
      country,
      postalCode,
    };
  }

  app.get('/api/geolocation/reverse', async (req, res) => {
    try {
      const lat = req.query.lat as string;
      const lon = req.query.lon as string;
      if (!lat || !lon) {
        return res.status(400).json({ error: 'lat and lon query parameters required' });
      }

      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
        {
          headers: {
            'User-Agent': 'OpenELabel-App/1.0 (contact@openelabel.org)',
          },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!response.ok) {
        return res.status(502).json({ error: 'Reverse geocode service unavailable' });
      }

      const data = await response.json();
      return res.json({
        success: true,
        ...formatNominatimResult(data, lat, lon),
      });
    } catch (err: any) {
      console.error('Reverse geocode error:', err);
      return res.status(500).json({ error: err.message || 'Failed to reverse geocode' });
    }
  });

  app.get('/api/geolocation/search', async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query || !query.trim()) {
        return res.status(400).json({ error: 'q query parameter required' });
      }

      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&accept-language=en&q=${encodeURIComponent(query)}&limit=1`,
        {
          headers: {
            'User-Agent': 'OpenELabel-App/1.0 (contact@openelabel.org)',
          },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!response.ok) {
        return res.status(502).json({ error: 'Geocoding service unavailable' });
      }

      const results = await response.json();
      if (!Array.isArray(results) || results.length === 0) {
        return res.status(404).json({ error: 'Location not found' });
      }

      const item = results[0];
      return res.json({
        success: true,
        ...formatNominatimResult(item, String(item.lat), String(item.lon)),
      });
    } catch (err: any) {
      console.error('Geocoding search error:', err);
      return res.status(500).json({ error: err.message || 'Failed to search location' });
    }
  });

  const saveProductImage = createImageSaver(uploadsDir);

  app.post('/api/get-url', requireAuth, uploadBlob.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No image file uploaded' });
    try {
      const url = await saveProductImage(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
      );
      return res.status(200).json({ url });
    } catch (error) {
      console.error('Image upload error:', error);
      return res.status(500).json({ error: 'Failed to upload image' });
    }
  });

  // Products routes
  app.get('/api/products', requireAuth, async (req, res) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const products = await storage.getProducts(userId);
      res.json(
        products.map(({ ownerId, createdBy, ...product }) => ({
          ...product,
          canEdit: ownerId === userId,
        })),
      );
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch products' });
    }
  });

  // Export route must come before /:id route
  app.get('/api/products/export', requireAuth, async (req, res) => {
    try {
      const userId = getAuthenticatedUserId(req);
      const format = String(req.query.format || 'xlsx').toLowerCase();
      const baseUrl = getRequestBaseUrl(req);
      const products = await storage.getProducts(userId);
      const rows = await Promise.all(
        products.map(async (product) => ({
          product,
          ingredients: await storage.getLabelIngredients(product.ingredientIds),
        })),
      );

      if (format === 'csv') {
        const buffer = await exportProductsCsv(rows, baseUrl);
        res.setHeader('Content-Disposition', 'attachment; filename=products.csv');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        return res.send(buffer);
      }

      const allUserIngredients = await storage.getIngredients(userId);
      const buffer = await exportProductsXlsx(rows, allUserIngredients, baseUrl, uploadsDir);
      res.setHeader('Content-Disposition', 'attachment; filename=products.xlsx');
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return res.send(buffer);
    } catch (error: any) {
      console.error('Export error details:', error);
      return res
        .status(500)
        .json({ error: 'Failed to export products', details: error?.message || String(error) });
    }
  });

  app.get('/api/public/products/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const product = await storage.getPublicProduct(id);
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }
      const { createdBy, ownerId, ...publicProduct } = product;
      const ingredients = await storage.getLabelIngredients(product.ingredientIds);
      res.json({ ...publicProduct, ingredients });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch product' });
    }
  });

  // QR scans with a shared location (from the public page or the Python QR tool)
  // ponytail: in-memory per-IP limit, resets on restart; use a shared store if running several replicas
  const scanHits = new Map<string, { count: number; reset: number }>();
  app.post('/api/public/scans', async (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const hit = scanHits.get(ip);
    if (!hit || hit.reset < now) {
      if (scanHits.size > 10000) scanHits.clear();
      scanHits.set(ip, { count: 1, reset: now + 60_000 });
    } else if (++hit.count > 60) {
      return res.status(429).json({ error: 'Too many scans, try again in a minute' });
    }

    const parsed = insertScanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid scan', details: parsed.error.issues });
    }
    try {
      if (!(await storage.getPublicProduct(parsed.data.productId))) {
        return res.status(404).json({ error: 'Product not found' });
      }
      const scan = await storage.createScan({ source: null, ...parsed.data });
      return res.status(201).json({ id: scan.id });
    } catch (error) {
      console.error('Scan save failed:', error);
      return res.status(500).json({ error: 'Failed to save scan' });
    }
  });

  // Scan locations as GeoJSON (opens in any map tool); off unless SCANS_EXPORT_KEY is set
  app.get('/api/scans.geojson', async (req, res) => {
    const key = process.env.SCANS_EXPORT_KEY;
    if (!key) return res.status(404).json({ error: 'Scan export is disabled (set SCANS_EXPORT_KEY)' });
    if (req.query.key !== key) return res.status(401).json({ error: 'Invalid export key' });
    try {
      const rows = await storage.getScans();
      return res.json({
        type: 'FeatureCollection',
        features: rows.map(({ lat, lng, ...props }) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: props,
        })),
      });
    } catch (error) {
      console.error('Scan export failed:', error);
      return res.status(500).json({ error: 'Failed to export scans' });
    }
  });

  app.get('/api/products/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = getAuthenticatedUserId(req);
      const product = await storage.getProduct(id, userId);
      if (!product) return res.status(404).json({ error: 'Product not found' });
      const { ownerId, createdBy, ...visibleProduct } = product;
      const ingredients = await storage.getLabelIngredients(product.ingredientIds);
      return res.json({ ...visibleProduct, ingredients, canEdit: ownerId === userId });
    } catch {
      return res.status(500).json({ error: 'Failed to fetch product' });
    }
  });

  app.post('/api/products', requireAuth, async (req, res) => {
    let validatedData;
    try {
      validatedData = insertProductSchema.omit({ createdBy: true, ownerId: true }).parse(req.body);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ error: 'Invalid product data', details: error.issues });
      }
      console.error('Unexpected product validation error:', error);
      return res.status(500).json({ error: 'Failed to validate product data' });
    }

    // Sync latitude / longitude and manufacturingLatitude / manufacturingLongitude
    if (validatedData.latitude && !validatedData.manufacturingLatitude) {
      validatedData.manufacturingLatitude = validatedData.latitude;
    } else if (validatedData.manufacturingLatitude && !validatedData.latitude) {
      validatedData.latitude = validatedData.manufacturingLatitude;
    }
    if (validatedData.longitude && !validatedData.manufacturingLongitude) {
      validatedData.manufacturingLongitude = validatedData.longitude;
    } else if (validatedData.manufacturingLongitude && !validatedData.longitude) {
      validatedData.longitude = validatedData.manufacturingLongitude;
    }

    try {
      const baseUrl = getRequestBaseUrl(req);
      const product = await storage.createProduct(
        {
          ...validatedData,
          createdBy: undefined,
          ownerId: getAuthenticatedUserId(req),
        },
        baseUrl
      );
      return res.status(201).json(product);
    } catch (error) {
      console.error('Product creation failed:', error);
      return res.status(500).json({ error: 'Failed to create product' });
    }
  });

  app.put('/api/products/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const validatedData = insertProductSchema
        .partial()
        .omit({ createdBy: true, ownerId: true, qrUrl: true })
        .parse(req.body);

      // Sync latitude / longitude and manufacturingLatitude / manufacturingLongitude
      if (validatedData.latitude && !validatedData.manufacturingLatitude) {
        validatedData.manufacturingLatitude = validatedData.latitude;
      } else if (validatedData.manufacturingLatitude && !validatedData.latitude) {
        validatedData.latitude = validatedData.manufacturingLatitude;
      }
      if (validatedData.longitude && !validatedData.manufacturingLongitude) {
        validatedData.manufacturingLongitude = validatedData.longitude;
      } else if (validatedData.manufacturingLongitude && !validatedData.longitude) {
        validatedData.longitude = validatedData.manufacturingLongitude;
      }

      const product = await storage.updateProduct(id, getAuthenticatedUserId(req), validatedData);
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }
      res.json(product);
    } catch (error) {
      res.status(400).json({ error: 'Invalid product data', details: error });
    }
  });

  app.delete('/api/products/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = await storage.deleteProduct(id, getAuthenticatedUserId(req));
      if (!success) {
        return res.status(404).json({ error: 'Product not found' });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete product' });
    }
  });

  // Image upload routes
  app.post('/api/products/:id/image', requireAuth, uploadBlob.single('image'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const ownerId = getAuthenticatedUserId(req);
      const product = await storage.getProduct(id, ownerId);

      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      const imageUrl = await saveProductImage(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
      );

      // Update product with new image URL
      const updatedProduct = await storage.updateProduct(id, ownerId, { imageUrl });

      if (!updatedProduct) {
        return res.status(500).json({ error: 'Failed to update product' });
      }

      res.json({ imageUrl, message: 'Image uploaded successfully' });
    } catch (error) {
      console.error('Image upload error:', error);
      res.status(500).json({ error: 'Failed to upload image' });
    }
  });

  app.delete('/api/products/:id/image', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const ownerId = getAuthenticatedUserId(req);
      const product = await storage.getProduct(id, ownerId);

      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      if (product.imageUrl) {
        // Delete the image file from disk if stored in local uploads
        const filename = path.basename(product.imageUrl);
        const imagePath = path.join(uploadsDir, filename);
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      }

      // Remove image URL from product
      const updatedProduct = await storage.updateProduct(id, ownerId, { imageUrl: null });

      if (!updatedProduct) {
        return res.status(500).json({ error: 'Failed to update product' });
      }

      res.json({ message: 'Image deleted successfully' });
    } catch (error) {
      console.error('Image delete error:', error);
      res.status(500).json({ error: 'Failed to delete image' });
    }
  });

  // Ingredients routes
  app.get('/api/ingredients', requireAuth, async (req, res) => {
    try {
      const ingredients = await storage.getIngredients(getAuthenticatedUserId(req));
      res.json(ingredients);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch ingredients' });
    }
  });

  // Export route must come before the parameterized route
  app.get('/api/ingredients/export', requireAuth, async (req, res) => {
    try {
      console.log('Starting ingredients export...');
      const ingredients = await storage.getIngredients(getAuthenticatedUserId(req));
      console.log(`Found ${ingredients.length} ingredients to export`);

      // Transform ingredients for Excel export
      const exportData = ingredients.map((ingredient) => ({
        Name: ingredient.name,
        Category: ingredient.category,
        'E Number': ingredient.eNumber,
        Allergens: Array.isArray(ingredient.allergens)
          ? ingredient.allergens.join(', ')
          : ingredient.allergens,
        Details: ingredient.details,
      }));

      console.log('Creating Excel worksheet...');
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Ingredients');

      console.log('Generating Excel buffer...');
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      console.log(`Buffer size: ${buffer.length} bytes`);

      res.setHeader('Content-Disposition', 'attachment; filename=ingredients.xlsx');
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.send(buffer);
      console.log('Export completed successfully');
    } catch (error: any) {
      console.error('Export error details:', error);
      console.error('Error stack:', error?.stack);
      res
        .status(500)
        .json({ error: 'Failed to export ingredients', details: error?.message || String(error) });
    }
  });

  app.get('/api/ingredients/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const ingredient = await storage.getIngredient(id, getAuthenticatedUserId(req));
      if (!ingredient) {
        return res.status(404).json({ error: 'Ingredient not found' });
      }
      res.json(ingredient);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch ingredient' });
    }
  });

  app.post('/api/ingredients', requireAuth, async (req, res) => {
    try {
      const validatedData = insertIngredientSchema.omit({ createdBy: true, ownerId: true }).parse(req.body);
      const ingredient = await storage.createIngredient({
        ...validatedData,
        createdBy: undefined,
        ownerId: getAuthenticatedUserId(req),
      });
      res.status(201).json(ingredient);
    } catch (error) {
      res.status(400).json({ error: 'Invalid ingredient data', details: error });
    }
  });

  app.put('/api/ingredients/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const validatedData = insertIngredientSchema
        .partial()
        .omit({ createdBy: true, ownerId: true })
        .parse(req.body);
      const ingredient = await storage.updateIngredient(id, getAuthenticatedUserId(req), validatedData);
      if (!ingredient) {
        return res.status(404).json({ error: 'Ingredient not found' });
      }
      res.json(ingredient);
    } catch (error) {
      res.status(400).json({ error: 'Invalid ingredient data', details: error });
    }
  });

  app.delete('/api/ingredients/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = await storage.deleteIngredient(id, getAuthenticatedUserId(req));
      if (!success) {
        return res.status(404).json({ error: 'Ingredient not found' });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete ingredient' });
    }
  });

function filterNonEmptyExcelRows<T extends Record<string, unknown>>(rows: T[]) {
  return rows
    .map((row, idx) => ({ row, rowNumber: idx + 2 }))
    .filter(
      ({ row }) =>
        row && Object.keys(row).length > 0 && !Object.values(row).every((val) => !val),
    );
}

function createImportResponder(req: Request, res: Response) {
  const wantsStream =
    req.query.stream === '1' ||
    String(req.headers.accept || '')
      .toLowerCase()
      .includes('application/x-ndjson');

  const writeLine = (payload: Record<string, unknown>) => {
    if (!wantsStream || res.writableEnded) return;
    res.write(`${JSON.stringify(payload)}\n`);
    const flushable = res as Response & { flush?: () => void };
    if (typeof flushable.flush === 'function') {
      flushable.flush();
    }
  };

  return {
    begin() {
      if (!wantsStream || res.headersSent) return;
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    },
    emit(payload: Record<string, unknown>) {
      writeLine(payload);
    },
    complete(payload: Record<string, unknown>) {
      if (wantsStream) {
        writeLine({ type: 'complete', ...payload });
        if (!res.writableEnded) res.end();
        return;
      }
      res.json(payload);
    },
    fail(status: number, error: string) {
      if (wantsStream && res.headersSent) {
        writeLine({ type: 'error', error });
        if (!res.writableEnded) res.end();
        return;
      }
      res.status(status).json({ error });
    },
  };
}

  // Excel/CSV Import route for Products (imports all fields, linked ingredients, and embedded/URL images)
  app.post('/api/products/import', requireAuth, uploadExcel.single('file'), async (req, res) => {
    const responder = createImportResponder(req, res);
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      responder.begin();
      responder.emit({
        type: 'stage',
        message: 'Reading spreadsheet & extracting embedded images...',
      });

      const userId = getAuthenticatedUserId(req);
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as Record<string, unknown>[];
      const nonEmptyRows = filterNonEmptyExcelRows(data);

      const { imagesByDataRow, sheetIngredients } = await extractWorkbookImagesAndSheetIngredients(
        req.file.buffer,
        req.file.originalname,
      );

      // Build user's ingredient lookup map (name.toLowerCase() -> Ingredient.id)
      const existingIngredients = await storage.getIngredients(userId);
      const ingByName = new Map<string, number>();
      for (const ing of existingIngredients) {
        ingByName.set(ing.name.trim().toLowerCase(), ing.id);
      }
      const sheetIngMeta = new Map(
        sheetIngredients.map((si) => [si.name.trim().toLowerCase(), si]),
      );

      const importedProducts: Awaited<ReturnType<typeof storage.createProduct>>[] = [];
      const errors: string[] = [];
      const baseUrl = getRequestBaseUrl(req);
      const total = nonEmptyRows.length;

      responder.emit({
        type: 'start',
        total,
        message: total > 0 ? `Starting import of ${total} products...` : 'No rows found to import',
      });

      for (let idx = 0; idx < nonEmptyRows.length; idx++) {
        const { row, rowNumber } = nonEmptyRows[idx];
        const i = rowNumber - 2;
        let itemLabel = `Row ${rowNumber}`;
        try {
          const mapped = extractMappedRow(row);
          if (!mapped.name) {
            errors.push(`Row ${rowNumber}: Name is required`);
            responder.emit({
              type: 'progress',
              current: idx + 1,
              total,
              itemName: itemLabel,
            });
            continue;
          }
          itemLabel = String(mapped.name);
          responder.emit({
            type: 'stage',
            current: idx,
            total,
            itemName: itemLabel,
            message: `Importing product ${idx + 1} of ${total}: ${itemLabel}`,
          });

          // Sync latitude/longitude aliases if only one pair is provided
          if (mapped.latitude && !mapped.manufacturingLatitude) {
            mapped.manufacturingLatitude = mapped.latitude;
          } else if (mapped.manufacturingLatitude && !mapped.latitude) {
            mapped.latitude = mapped.manufacturingLatitude;
          }
          if (mapped.longitude && !mapped.manufacturingLongitude) {
            mapped.manufacturingLongitude = mapped.longitude;
          } else if (mapped.manufacturingLongitude && !mapped.longitude) {
            mapped.longitude = mapped.manufacturingLongitude;
          }

          // Restore image (prefer embedded Excel image, fall back to Image URL)
          const restoredImageUrl = await importProductImage(
            imagesByDataRow.get(i),
            mapped.imageUrl,
            saveProductImage,
          );
          if (restoredImageUrl) {
            mapped.imageUrl = restoredImageUrl;
          } else {
            delete mapped.imageUrl;
          }

          // Restore/link ingredients into this user's own inventory
          const rowIngs = parseRowIngredientsInput(mapped.ingredientsData, mapped.ingredientsText);
          const ingredientIds: number[] = [];
          for (const ingItem of rowIngs) {
            const key = ingItem.name.trim().toLowerCase();
            let ingId = ingByName.get(key);
            if (!ingId) {
              const meta = sheetIngMeta.get(key);
              const createdIng = await storage.createIngredient({
                name: ingItem.name.trim(),
                category: ingItem.category || meta?.category,
                eNumber: ingItem.eNumber || meta?.eNumber,
                allergens: ingItem.allergens.length ? ingItem.allergens : meta?.allergens || [],
                details: ingItem.details || meta?.details,
                ownerId: userId,
              });
              ingId = createdIng.id;
              ingByName.set(key, ingId);
            }
            if (!ingredientIds.includes(ingId)) {
              ingredientIds.push(ingId);
            }
          }
          if (ingredientIds.length > 0) {
            mapped.ingredientIds = ingredientIds;
          }

          delete mapped.ingredientsText;
          delete mapped.ingredientsData;

          const result = importProductSchema.safeParse(mapped);
          if (!result.success) {
            errors.push(`Row ${rowNumber}: ${result.error.errors.map((e) => e.message).join(', ')}`);
            responder.emit({
              type: 'progress',
              current: idx + 1,
              total,
              itemName: itemLabel,
            });
            continue;
          }

          const product = await storage.createProduct(
            {
              ...result.data,
              createdBy: undefined,
              ownerId: userId,
            },
            baseUrl,
          );
          importedProducts.push(product);
          responder.emit({
            type: 'progress',
            current: idx + 1,
            total,
            itemName: itemLabel,
          });
        } catch (error) {
          console.error(`Error processing row ${rowNumber}:`, error);
          errors.push(`Row ${rowNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          responder.emit({
            type: 'progress',
            current: idx + 1,
            total,
            itemName: itemLabel,
          });
        }
      }

      responder.complete({
        success: true,
        imported: importedProducts.length,
        errors,
        products: importedProducts,
      });
    } catch (error) {
      console.error('Import error:', error);
      responder.fail(500, 'Failed to import products');
    }
  });

  // Excel Import/Export routes for Ingredients
  app.post('/api/ingredients/import', requireAuth, uploadExcel.single('file'), async (req, res) => {
    const responder = createImportResponder(req, res);
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      responder.begin();
      responder.emit({
        type: 'stage',
        message: 'Reading spreadsheet...',
      });

      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];
      const nonEmptyRows = filterNonEmptyExcelRows(data);

      const importedIngredients: Awaited<ReturnType<typeof storage.createIngredient>>[] = [];
      const errors: string[] = [];
      const total = nonEmptyRows.length;

      responder.emit({
        type: 'start',
        total,
        message: total > 0 ? `Starting import of ${total} ingredients...` : 'No rows found to import',
      });

      for (let idx = 0; idx < nonEmptyRows.length; idx++) {
        const { row, rowNumber } = nonEmptyRows[idx];
        let itemLabel = `Row ${rowNumber}`;
        try {
          const rawAllergens = row.allergens || row.Allergens || row.ALLERGENS;
          const ingredientData = {
            name: row.name || row.Name || row.NAME,
            category: row.category || row.Category || row.CATEGORY,
            eNumber: row.eNumber || row['E Number'] || row.E_NUMBER || row.enumber,
            allergens:
              typeof rawAllergens === 'string'
                ? rawAllergens.split(',').map((a: string) => a.trim())
                : rawAllergens || [],
            details: row.details || row.Details || row.DETAILS || null,
          };

          // Validate required fields
          if (!ingredientData.name) {
            errors.push(`Row ${rowNumber}: Name is required`);
            responder.emit({
              type: 'progress',
              current: idx + 1,
              total,
              itemName: itemLabel,
            });
            continue;
          }

          itemLabel = String(ingredientData.name);
          responder.emit({
            type: 'stage',
            current: idx,
            total,
            itemName: itemLabel,
            message: `Importing ingredient ${idx + 1} of ${total}: ${itemLabel}`,
          });

          const result = insertIngredientSchema.safeParse(ingredientData);
          if (!result.success) {
            errors.push(`Row ${rowNumber}: ${result.error.errors.map((e) => e.message).join(', ')}`);
            responder.emit({
              type: 'progress',
              current: idx + 1,
              total,
              itemName: itemLabel,
            });
            continue;
          }

          const ingredient = await storage.createIngredient({
            ...result.data,
            createdBy: undefined,
            ownerId: getAuthenticatedUserId(req),
          });
          importedIngredients.push(ingredient);
          responder.emit({
            type: 'progress',
            current: idx + 1,
            total,
            itemName: itemLabel,
          });
        } catch (error) {
          errors.push(`Row ${rowNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          responder.emit({
            type: 'progress',
            current: idx + 1,
            total,
            itemName: itemLabel,
          });
        }
      }

      responder.complete({
        success: true,
        imported: importedIngredients.length,
        errors: errors,
        ingredients: importedIngredients,
      });
    } catch (error) {
      console.error('Import error:', error);
      responder.fail(500, 'Failed to import ingredients');
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
