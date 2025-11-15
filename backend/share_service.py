#!/usr/bin/env python3
"""
Servicio Flask para Shopper App
- Sirve archivos estáticos
- API para crear links compartibles
- Galería de productos compartidos
"""

from flask import Flask, request, jsonify, render_template_string, send_from_directory
from flask_cors import CORS
from functools import wraps
import os
import json
import uuid
import hashlib
import secrets
from datetime import datetime, timedelta
import sqlite3
import requests
import jwt
import bcrypt

# Obtener la ruta base del proyecto (un nivel arriba de backend/)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC_DIR = os.path.join(BASE_DIR, 'static')
WEB_DIR = os.path.join(BASE_DIR, 'web')
TEMPLATES_DIR = os.path.join(BASE_DIR, 'templates')

app = Flask(__name__, 
            static_folder=STATIC_DIR, 
            static_url_path='/static',
            template_folder=TEMPLATES_DIR)
CORS(app)

# Configuración
ADMIN_WHATSAPP_NUMBER = os.getenv('ADMIN_WHATSAPP_NUMBER', '507XXXXXXX')  # Número del administrador
WHATSAPP_API_URL = os.getenv('WHATSAPP_API_URL', 'http://localhost:3000/send')
SHARE_LINK_BASE = os.getenv('SHARE_LINK_BASE', 'https://shopper.etsrv.site')

# Base de datos SQLite
DB_PATH = os.getenv('SHOPPER_DB', '/tmp/shopper_share.db')

# JWT Configuration
JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', secrets.token_urlsafe(32))
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_DAYS = int(os.getenv('JWT_EXPIRATION_DAYS', 7))

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cur = conn.cursor()
    # Usuarios con email como identificador principal (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            email TEXT NOT NULL,
            company_id TEXT NOT NULL,
            phone TEXT,
            name TEXT NOT NULL,
            admin_phone TEXT,
            password_hash TEXT,
            pass_hash TEXT,
            role TEXT DEFAULT 'user',
            status TEXT DEFAULT 'active',
            invited_by TEXT,
            invitation_token TEXT,
            invitation_expires_at TEXT,
            last_login_at TEXT,
            created_at TEXT,
            PRIMARY KEY (email, company_id),
            UNIQUE(email)
        )
        """
    )
    # Shares persistentes (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS shares (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            creator_phone TEXT,
            payload TEXT NOT NULL,
            created_at TEXT,
            expires_at TEXT,
            views INTEGER DEFAULT 0
        )
        """
    )
    # Productos individuales (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            creator_phone TEXT,
            image_uri TEXT,
            base_price REAL,
            final_price REAL,
            category TEXT,
            timestamp TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    # Pedidos de clientes (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            share_id TEXT,
            creator_phone TEXT,
            admin_phone TEXT,
            customer_name TEXT,
            selected_products TEXT NOT NULL,
            total_amount REAL,
            status TEXT DEFAULT 'pending',
            created_at TEXT,
            confirmed_at TEXT,
            paid_at TEXT,
            notes TEXT
        )
        """
    )
    # Configuración de empresa (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS company (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            slug TEXT UNIQUE,
            domain TEXT,
            logo_url TEXT,
            created_at TEXT,
            updated_at TEXT
        )
        """
    )
    
    # Clientes/Usuarios que reciben links o hacen pedidos (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS customers (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT,
            phone TEXT,
            email TEXT,
            first_view_at TEXT,
            last_view_at TEXT,
            total_orders INTEGER DEFAULT 0,
            total_spent REAL DEFAULT 0,
            created_at TEXT
        )
        """
    )
    
    # Administradores (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS admins (
            phone TEXT,
            company_id TEXT NOT NULL,
            name TEXT,
            email TEXT,
            is_active INTEGER DEFAULT 1,
            created_at TEXT,
            PRIMARY KEY (phone, company_id)
        )
        """
    )
    
    # Recuperación de PIN (links temporales) (multi-tenant)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS pin_recovery (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT,
            token TEXT UNIQUE NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER DEFAULT 0,
            created_at TEXT
        )
        """
    )
    
    # Sesiones JWT (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            company_id TEXT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            device_info TEXT,
            ip_address TEXT,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            last_activity TEXT NOT NULL,
            is_active INTEGER DEFAULT 1
        )
        """
    )
    
    # Licencias (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS licenses (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            license_type TEXT NOT NULL,
            max_users INTEGER NOT NULL,
            price_per_month REAL,
            commission_percentage REAL DEFAULT 0.0,
            commission_fixed REAL DEFAULT 0.0,
            currency TEXT DEFAULT 'USD',
            payment_provider TEXT,
            payment_status TEXT DEFAULT 'pending',
            renewal_method TEXT DEFAULT 'auto',
            provider_subscription_id TEXT,
            provider_customer_id TEXT,
            last_payment_at TEXT,
            next_payment_at TEXT,
            payment_failure_count INTEGER DEFAULT 0,
            payment_failure_reason TEXT,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            is_active INTEGER DEFAULT 1,
            FOREIGN KEY (company_id) REFERENCES company(id)
        )
        """
    )
    
    # Comisiones (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS commissions (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            order_id TEXT NOT NULL,
            seller_phone TEXT,
            order_amount REAL NOT NULL,
            commission_percentage REAL DEFAULT 0.0,
            commission_fixed REAL DEFAULT 0.0,
            commission_total REAL NOT NULL,
            currency TEXT DEFAULT 'USD',
            calculated_at TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            paid_at TEXT,
            notes TEXT,
            FOREIGN KEY (company_id) REFERENCES company(id),
            FOREIGN KEY (order_id) REFERENCES orders(id)
        )
        """
    )
    
    # Pagos (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS payments (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            license_id TEXT NOT NULL,
            payment_provider TEXT NOT NULL,
            provider_payment_id TEXT UNIQUE,
            amount REAL NOT NULL,
            currency TEXT DEFAULT 'USD',
            status TEXT DEFAULT 'pending',
            payment_method TEXT,
            description TEXT,
            invoice_url TEXT,
            paid_at TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (company_id) REFERENCES company(id),
            FOREIGN KEY (license_id) REFERENCES licenses(id)
        )
        """
    )
    
    # Configuración de comisiones por tipo de licencia (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS commission_settings (
            id TEXT PRIMARY KEY,
            license_type TEXT NOT NULL UNIQUE,
            percentage REAL DEFAULT 0.0,
            fixed_amount REAL DEFAULT 0.0,
            minimum_order REAL DEFAULT 0.0,
            created_at TEXT,
            updated_at TEXT
        )
        """
    )
    
    # Historial de licencias (NUEVA)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS license_history (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            license_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_license_type TEXT,
            to_license_type TEXT,
            from_max_users INTEGER,
            to_max_users INTEGER,
            reason TEXT,
            performed_by TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (company_id) REFERENCES company(id),
            FOREIGN KEY (license_id) REFERENCES licenses(id)
        )
        """
    )
    
    # Tipos de cambio (NUEVA - opcional)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS exchange_rates (
            id TEXT PRIMARY KEY,
            from_currency TEXT NOT NULL,
            to_currency TEXT NOT NULL,
            rate REAL NOT NULL,
            source TEXT,
            updated_at TEXT NOT NULL,
            UNIQUE(from_currency, to_currency)
        )
        """
    )
    
    # Migración: Agregar columnas company_id si no existen (para BDs existentes)
    migration_columns = [
        ("company", "slug", "TEXT"),
        ("company", "domain", "TEXT"),
        ("company", "owner_phone", "TEXT"),
        ("company", "license_type", "TEXT"),
        ("company", "max_users", "INTEGER"),
        ("company", "current_users", "INTEGER"),
        ("company", "status", "TEXT"),
        ("company", "subscription_expires_at", "TEXT"),
        ("users", "company_id", "TEXT"),
        ("users", "email", "TEXT"),
        ("users", "password_hash", "TEXT"),
        ("users", "role", "TEXT"),
        ("users", "invited_by", "TEXT"),
        ("users", "invitation_token", "TEXT"),
        ("users", "invitation_expires_at", "TEXT"),
        ("users", "status", "TEXT"),
        ("users", "last_login_at", "TEXT"),
        ("shares", "company_id", "TEXT"),
        ("products", "company_id", "TEXT"),
        ("orders", "company_id", "TEXT"),
        ("orders", "customer_name", "TEXT"),
        ("orders", "paid_at", "TEXT"),
        ("orders", "currency", "TEXT"),
        ("orders", "commission_applied", "INTEGER"),
        ("orders", "commission_amount", "REAL"),
        ("orders", "commission_id", "TEXT"),
        ("customers", "company_id", "TEXT"),
        ("admins", "company_id", "TEXT"),
        ("pin_recovery", "company_id", "TEXT")
    ]
    
    for table, column, column_type in migration_columns:
        try:
            cur.execute(f"ALTER TABLE {table} ADD COLUMN {column} {column_type}")
        except sqlite3.OperationalError:
            pass  # Columna ya existe
    
    # Migrar datos existentes: asignar company_id = 'default' si es NULL
    default_company_id = 'default'
    
    # Verificar si existe empresa default, si no, crearla
    # Primero verificar estructura de tabla company (puede tener INTEGER o TEXT id)
    try:
        existing_default = cur.execute("SELECT id FROM company WHERE id=?", (default_company_id,)).fetchone()
    except:
        # Si falla, puede ser que tenga INTEGER id, intentar migración
        existing_old = cur.execute("SELECT * FROM company LIMIT 1").fetchone()
        if existing_old:
            # Migrar empresa existente a nueva estructura
            old_id = existing_old['id']
            cur.execute(
                """UPDATE company SET id=?, slug=? WHERE id=?""",
                (default_company_id, 'default', old_id)
            )
            existing_default = True
        else:
            existing_default = None
    
    if not existing_default:
        cur.execute(
            """INSERT INTO company (id, name, slug, created_at, updated_at) 
               VALUES (?, ?, ?, ?, ?)""",
            (default_company_id, "Empresa Default", "default", datetime.now().isoformat(), datetime.now().isoformat())
        )
    
    # Asignar company_id = 'default' a registros que no lo tengan
    migration_tables = ['users', 'shares', 'products', 'orders', 'customers', 'admins', 'pin_recovery']
    for table in migration_tables:
        try:
            cur.execute(f"UPDATE {table} SET company_id = ? WHERE company_id IS NULL", (default_company_id,))
        except sqlite3.OperationalError:
            pass
    
    # Inicializar datos de configuración de comisiones
    commission_defaults = [
        ('1', 'basic', 2.5, 0.50, 0.0, datetime.now().isoformat(), datetime.now().isoformat()),
        ('2', 'pro', 2.0, 0.30, 0.0, datetime.now().isoformat(), datetime.now().isoformat()),
        ('3', 'enterprise', 1.5, 0.20, 0.0, datetime.now().isoformat(), datetime.now().isoformat())
    ]
    
    for comm_id, lic_type, pct, fixed, minimum, created, updated in commission_defaults:
        try:
            cur.execute("""
                INSERT OR IGNORE INTO commission_settings 
                (id, license_type, percentage, fixed_amount, minimum_order, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (comm_id, lic_type, pct, fixed, minimum, created, updated))
        except:
            pass
    
    # Crear índices para performance
    indexes = [
        "CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_shares_company ON shares(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_products_company ON products(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_orders_company ON orders(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_customers_company ON customers(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_admins_company ON admins(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_pin_recovery_company ON pin_recovery(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, company_id)",
        "CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash)",
        "CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(is_active, expires_at)",
        "CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)",
        "CREATE INDEX IF NOT EXISTS idx_licenses_company ON licenses(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_commissions_company ON commissions(company_id)",
        "CREATE INDEX IF NOT EXISTS idx_payments_company ON payments(company_id)"
    ]
    
    for index_sql in indexes:
        try:
            cur.execute(index_sql)
        except sqlite3.OperationalError:
            pass
    
    conn.commit()
    conn.close()

# ==================== AUTHENTICATION FUNCTIONS ====================

def hash_password(password):
    """Hash password usando bcrypt"""
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password, password_hash):
    """Verifica password contra hash"""
    try:
        return bcrypt.checkpw(password.encode('utf-8'), password_hash.encode('utf-8'))
    except:
        return False

def generate_jwt_token(user_id, company_id, expires_days=None):
    """Genera token JWT"""
    if expires_days is None:
        expires_days = JWT_EXPIRATION_DAYS
    
    payload = {
        'user_id': user_id,
        'company_id': company_id,
        'exp': datetime.utcnow() + timedelta(days=expires_days),
        'iat': datetime.utcnow()
    }
    
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)

def verify_jwt_token(token):
    """Verifica y decodifica token JWT"""
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def hash_token(token):
    """Hashea token para almacenamiento seguro"""
    return hashlib.sha256(token.encode()).hexdigest()

def is_session_active(token_hash):
    """Verifica si sesión está activa"""
    conn = get_db()
    cur = conn.cursor()
    
    session = cur.execute("""
        SELECT is_active, expires_at FROM sessions
        WHERE token_hash=? AND is_active=1
    """, (token_hash,)).fetchone()
    
    conn.close()
    
    if not session:
        return False
    
    expires_at = datetime.fromisoformat(session['expires_at'])
    return expires_at > datetime.now()

def update_session_activity(token_hash):
    """Actualiza última actividad de sesión"""
    conn = get_db()
    cur = conn.cursor()
    
    cur.execute("""
        UPDATE sessions SET last_activity=?
        WHERE token_hash=?
    """, (datetime.now().isoformat(), token_hash))
    
    conn.commit()
    conn.close()

def get_license_config(license_type):
    """Obtiene configuración de licencia"""
    conn = get_db()
    cur = conn.cursor()
    
    config = cur.execute("""
        SELECT percentage, fixed_amount, minimum_order
        FROM commission_settings
        WHERE license_type=?
    """, (license_type,)).fetchone()
    
    conn.close()
    
    max_users_map = {
        'basic': 3,
        'pro': 10,
        'enterprise': 999999  # Ilimitado
    }
    
    if config:
        return {
            'max_users': max_users_map.get(license_type, 3),
            'commission_percentage': config['percentage'],
            'commission_fixed': config['fixed_amount'],
            'minimum_order': config['minimum_order']
        }
    else:
        # Valores por defecto
        return {
            'max_users': max_users_map.get(license_type, 3),
            'commission_percentage': 2.5,
            'commission_fixed': 0.50,
            'minimum_order': 0.0
        }

def require_auth(f):
    """Decorador para requerir autenticación"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        token = None
        
        # Buscar token en header Authorization
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            token = auth_header.split(' ')[1]
        
        # Si no hay en header, buscar en cookie
        if not token:
            token = request.cookies.get('auth_token')
        
        if not token:
            return jsonify({'error': 'No autorizado', 'code': 'NO_TOKEN'}), 401
        
        # Verificar token
        payload = verify_jwt_token(token)
        if not payload:
            return jsonify({'error': 'Token inválido o expirado', 'code': 'INVALID_TOKEN'}), 401
        
        # Verificar sesión activa
        token_hash = hash_token(token)
        if not is_session_active(token_hash):
            return jsonify({'error': 'Sesión expirada', 'code': 'SESSION_EXPIRED'}), 401
        
        # Agregar info de usuario al request
        request.current_user = {
            'user_id': payload['user_id'],
            'company_id': payload['company_id']
        }
        
        # Actualizar última actividad
        update_session_activity(token_hash)
        
        return f(*args, **kwargs)
    
    return decorated_function

def require_active_license(f):
    """Decorador que valida licencia activa"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        company_id = request.current_user['company_id']
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar estado de compañía
        company = cur.execute("""
            SELECT status FROM company WHERE id=?
        """, (company_id,)).fetchone()
        
        if not company or company['status'] != 'active':
            conn.close()
            return jsonify({
                'error': 'Compañía suspendida. Renueva tu licencia para continuar.',
                'code': 'COMPANY_SUSPENDED'
            }), 403
        
        # Verificar licencia activa
        license = cur.execute("""
            SELECT is_active, expires_at FROM licenses
            WHERE company_id=? AND is_active=1
            ORDER BY created_at DESC LIMIT 1
        """, (company_id,)).fetchone()
        
        if not license:
            conn.close()
            return jsonify({
                'error': 'No hay licencia activa',
                'code': 'NO_ACTIVE_LICENSE'
            }), 403
        
        expires_at = datetime.fromisoformat(license['expires_at'])
        if expires_at < datetime.now():
            conn.close()
            return jsonify({
                'error': 'Licencia expirada. Renueva para continuar.',
                'code': 'LICENSE_EXPIRED'
            }), 403
        
        conn.close()
        return f(*args, **kwargs)
    
    return decorated_function

def find_user_by_identifier(identifier, company_id=None):
    """Busca usuario por email (solo email ahora)"""
    conn = get_db()
    cur = conn.cursor()
    
    # Normalizar email (lowercase, strip)
    email = identifier.strip().lower()
    
    # Validar formato básico de email
    if '@' not in email or '.' not in email:
        conn.close()
        return None
    
    # Construir query
    if company_id:
        query = """
            SELECT email, company_id, phone, name, password_hash, pass_hash, role, status
            FROM users
            WHERE email=? AND company_id=?
        """
        params = [email, company_id]
    else:
        query = """
            SELECT email, company_id, phone, name, password_hash, pass_hash, role, status
            FROM users
            WHERE email=?
        """
        params = [email]
    
    user = cur.execute(query, params).fetchone()
    conn.close()
    
    if user:
        return dict(user)
    return None

# ==================== END AUTHENTICATION FUNCTIONS ====================

def get_company_id_from_request():
    """Obtiene company_id del request (header, query param, o default)"""
    # Prioridad: header > query param > default
    company_id = request.headers.get('X-Company-Id') or request.args.get('company_id')
    if not company_id:
        # Fallback a 'default' si no se especifica
        company_id = 'default'
    return company_id

def validate_company_access(user_phone, company_id):
    """Valida que un usuario tenga acceso a una empresa"""
    conn = get_db()
    cur = conn.cursor()
    user = cur.execute(
        "SELECT company_id FROM users WHERE phone=? AND company_id=?",
        (user_phone, company_id)
    ).fetchone()
    conn.close()
    return user is not None

def resolve_admin_number_for_share(share_row):
    """Obtiene el número de admin para un share: perfil del creador, owner de la compañía, o env por defecto."""
    conn = get_db()
    cur = conn.cursor()
    
    try:
        # Obtener company_id del share
        share_company_id = None
        creator_phone = None
        if isinstance(share_row, sqlite3.Row):
            share_company_id = share_row['company_id']
            creator_phone = share_row['creator_phone']
        elif isinstance(share_row, dict):
            share_company_id = share_row.get('company_id')
            creator_phone = share_row.get('creator_phone')
        
        # ESTRATEGIA 1: Si tiene creator_phone, buscar su admin_phone
        if creator_phone:
            # Intentar con company_id del share
            if share_company_id and share_company_id != 'default':
                u = cur.execute(
                    "SELECT admin_phone FROM users WHERE phone=? AND company_id=?",
                    (creator_phone, share_company_id)
                ).fetchone()
                if u and u['admin_phone']:
                    conn.close()
                    return str(u['admin_phone'])
            
            # Si no encuentra, buscar sin company_id (puede ser share antiguo)
            u = cur.execute(
                "SELECT admin_phone, company_id FROM users WHERE phone=? LIMIT 1",
                (creator_phone,)
            ).fetchone()
            if u and u['admin_phone']:
                conn.close()
                return str(u['admin_phone'])
        
        # ESTRATEGIA 2: Buscar owner de la compañía (si company_id es válido)
        if share_company_id and share_company_id != 'default':
            owner = cur.execute(
                "SELECT phone, admin_phone FROM users WHERE company_id=? AND role='owner' LIMIT 1",
                (share_company_id,)
            ).fetchone()
            if owner:
                admin = owner['admin_phone'] or owner['phone']
                if admin:
                    conn.close()
                    return str(admin)
            
            # Buscar en tabla company
            company = cur.execute(
                "SELECT admin_phone, owner_phone FROM company WHERE id=? LIMIT 1",
                (share_company_id,)
            ).fetchone()
            if company:
                admin = company.get('admin_phone') or company.get('owner_phone')
                if admin:
                    conn.close()
                    return str(admin)
        
        # ESTRATEGIA 3: Si company_id es 'default', buscar el último usuario creado (más reciente)
        # Esto maneja shares antiguos creados antes del sistema multi-tenant
        if share_company_id == 'default' or not share_company_id:
            # Buscar el usuario más reciente que tenga admin_phone
            recent_user = cur.execute(
                "SELECT phone, admin_phone, company_id FROM users WHERE admin_phone IS NOT NULL ORDER BY created_at DESC LIMIT 1"
            ).fetchone()
            if recent_user and recent_user['admin_phone']:
                conn.close()
                return str(recent_user['admin_phone'])
            
            # Si no tiene admin_phone, usar su propio phone como admin
            recent_user_phone = cur.execute(
                "SELECT phone FROM users ORDER BY created_at DESC LIMIT 1"
            ).fetchone()
            if recent_user_phone:
                conn.close()
                return str(recent_user_phone['phone'])
        
    except Exception as e:
        print(f"Error en resolve_admin_number_for_share: {e}")
        pass  # Continuar con fallback
    
    conn.close()
    return ADMIN_WHATSAPP_NUMBER

def generate_share_id():
    """Genera un ID único para compartir productos"""
    return str(uuid.uuid4())[:12]

# ==================== AUTHENTICATION ENDPOINTS ====================

@app.route('/api/auth/login', methods=['POST'])
def login():
    """Login de usuario - Genera JWT token"""
    try:
        data = request.json or {}
        email = data.get('email', '').strip().lower()  # Solo email ahora
        password = data.get('password', '')
        remember_me = data.get('remember_me', False)
        
        if not email or not password:
            return jsonify({'error': 'Email y contraseña requeridos', 'code': 'MISSING_CREDENTIALS'}), 400
        
        # Validar formato de email básico
        if '@' not in email or '.' not in email:
            return jsonify({'error': 'Email inválido', 'code': 'INVALID_EMAIL'}), 400
        
        # Buscar usuario por email
        user = find_user_by_identifier(email)
        
        if not user:
            return jsonify({'error': 'Credenciales inválidas', 'code': 'INVALID_CREDENTIALS'}), 401
        
        # Si usuario tiene múltiples company_id, necesitaríamos company_id en request
        # Por ahora, asumimos que identifier es único o tomamos el primero
        
        # Verificar password
        if not user.get('password_hash'):
            # Si no tiene password_hash, puede tener pass_hash (PIN antiguo) - permitir migración
            if user.get('pass_hash'):
                # Verificar PIN antiguo con SHA-256
                pin_hash = hashlib.sha256(password.encode('utf-8')).hexdigest()
                if pin_hash == user['pass_hash']:
                    # Migrar a password_hash
                    password_hash_new = hash_password(password)
                    conn = get_db()
                    cur = conn.cursor()
                    cur.execute("""
                        UPDATE users SET password_hash=? WHERE email=? AND company_id=?
                    """, (password_hash_new, user['email'], user['company_id']))
                    conn.commit()
                    conn.close()
                else:
                    return jsonify({'error': 'Credenciales inválidas', 'code': 'INVALID_CREDENTIALS'}), 401
            else:
                return jsonify({'error': 'Usuario no tiene contraseña configurada', 'code': 'NO_PASSWORD'}), 401
        else:
            if not verify_password(password, user['password_hash']):
                return jsonify({'error': 'Credenciales inválidas', 'code': 'INVALID_CREDENTIALS'}), 401
        
        # Verificar estado del usuario
        if user.get('status') == 'suspended':
            return jsonify({'error': 'Usuario suspendido', 'code': 'USER_SUSPENDED'}), 403
        
        if user.get('status') == 'pending':
            return jsonify({'error': 'Usuario pendiente de activación', 'code': 'USER_PENDING'}), 403
        
        company_id = user['company_id']
        user_email = user['email']  # Usar email como user_id en JWT
        
        # Generar JWT token
        expires_days = 30 if remember_me else JWT_EXPIRATION_DAYS
        token = generate_jwt_token(user_email, company_id, expires_days)
        token_hash = hash_token(token)
        
        # Guardar sesión en BD
        session_id = str(uuid.uuid4())[:12]
        now = datetime.now()
        expires_at = now + timedelta(days=expires_days)
        
        conn = get_db()
        cur = conn.cursor()
        
        cur.execute("""
            INSERT INTO sessions (
                id, user_id, company_id, token_hash, device_info,
                ip_address, created_at, expires_at, last_activity, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        """, (
            session_id, user_email, company_id, token_hash,
            request.headers.get('User-Agent', ''),
            request.remote_addr,
            now.isoformat(), expires_at.isoformat(), now.isoformat()
        ))
        
        # Actualizar last_login_at
        cur.execute("""
            UPDATE users SET last_login_at=? WHERE email=? AND company_id=?
        """, (now.isoformat(), user_email, company_id))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'token': token,
            'user': {
                'email': user_email,
                'name': user['name'],
                'phone': user.get('phone'),
                'company_id': company_id,
                'role': user.get('role', 'seller')
            },
            'expires_in': expires_days * 24 * 60 * 60  # segundos
        })
    
    except Exception as e:
        return jsonify({'error': str(e), 'code': 'SERVER_ERROR'}), 500

@app.route('/api/auth/logout', methods=['POST'])
@require_auth
def logout():
    """Cerrar sesión - Invalida token"""
    try:
        token = None
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            token = auth_header.split(' ')[1]
        
        if token:
            token_hash = hash_token(token)
            conn = get_db()
            cur = conn.cursor()
            
            cur.execute("""
                UPDATE sessions SET is_active=0 WHERE token_hash=?
            """, (token_hash,))
            
            conn.commit()
            conn.close()
        
        return jsonify({'success': True, 'message': 'Sesión cerrada'})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/refresh', methods=['POST'])
@require_auth
def refresh_token():
    """Renovar token JWT"""
    try:
        user_id = request.current_user['user_id']
        company_id = request.current_user['company_id']
        
        # Generar nuevo token
        token = generate_jwt_token(user_id, company_id, JWT_EXPIRATION_DAYS)
        token_hash = hash_token(token)
        
        # Actualizar sesión
        now = datetime.now()
        expires_at = now + timedelta(days=JWT_EXPIRATION_DAYS)
        
        conn = get_db()
        cur = conn.cursor()
        
        # Invalidar sesión anterior
        old_token = request.headers.get('Authorization', '').split(' ')[1] if 'Authorization' in request.headers else None
        if old_token:
            old_hash = hash_token(old_token)
            cur.execute("UPDATE sessions SET is_active=0 WHERE token_hash=?", (old_hash,))
        
        # Crear nueva sesión
        session_id = str(uuid.uuid4())[:12]
        cur.execute("""
            INSERT INTO sessions (
                id, user_id, company_id, token_hash, device_info,
                ip_address, created_at, expires_at, last_activity, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        """, (
            session_id, user_id, company_id, token_hash,
            request.headers.get('User-Agent', ''),
            request.remote_addr,
            now.isoformat(), expires_at.isoformat(), now.isoformat()
        ))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'token': token,
            'expires_in': JWT_EXPIRATION_DAYS * 24 * 60 * 60
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/sessions', methods=['GET'])
@require_auth
def get_sessions():
    """Obtener sesiones activas del usuario"""
    try:
        user_id = request.current_user['user_id']
        company_id = request.current_user['company_id']
        
        conn = get_db()
        cur = conn.cursor()
        
        sessions = cur.execute("""
            SELECT id, device_info, ip_address, created_at, 
                   expires_at, last_activity, is_active
            FROM sessions
            WHERE user_id=? AND company_id=? AND is_active=1
            ORDER BY last_activity DESC
        """, (user_id, company_id)).fetchall()
        
        conn.close()
        
        return jsonify({
            'success': True,
            'sessions': [dict(s) for s in sessions]
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/sessions/<session_id>/revoke', methods=['DELETE'])
@require_auth
def revoke_session(session_id):
    """Revocar sesión específica"""
    try:
        user_id = request.current_user['user_id']
        company_id = request.current_user['company_id']
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar que la sesión pertenece al usuario
        session = cur.execute("""
            SELECT id FROM sessions
            WHERE id=? AND user_id=? AND company_id=?
        """, (session_id, user_id, company_id)).fetchone()
        
        if not session:
            conn.close()
            return jsonify({'error': 'Sesión no encontrada'}), 404
        
        cur.execute("UPDATE sessions SET is_active=0 WHERE id=?", (session_id,))
        conn.commit()
        conn.close()
        
        return jsonify({'success': True, 'message': 'Sesión revocada'})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== END AUTHENTICATION ENDPOINTS ====================

@app.route('/static/<path:filename>')
def static_files(filename):
    """Sirve archivos estáticos desde el directorio static/"""
    return send_from_directory(STATIC_DIR, filename)

@app.route('/db_viewer.html')
def db_viewer():
    """Visor de base de datos"""
    return send_from_directory(WEB_DIR, 'db_viewer.html')

@app.route('/')
def index():
    """Redirige a la app principal"""
    return send_from_directory(WEB_DIR, 'index.html')

@app.route('/web_demo.html')
def web_demo():
    """Sirve la app principal"""
    return send_from_directory(WEB_DIR, 'web_demo.html')

@app.route('/api/share', methods=['POST'])
def create_share():
    """Crea un link compartible para productos seleccionados"""
    try:
        data = request.json
        products = data.get('products', [])
        creator_phone = data.get('creator_phone')  # opcional, desde frontend
        vendor_phone = data.get('vendor_phone', '').strip()  # Número del vendedor desde configuración
        dynamic = data.get('dynamic', False)  # Si es share dinámico
        
        # Intentar obtener usuario del token JWT si está autenticado
        company_id = None
        auth_token = request.headers.get('Authorization', '').replace('Bearer ', '').strip()
        if auth_token:
            try:
                payload = verify_jwt_token(auth_token)
                if payload:
                    creator_phone = payload.get('user_id')  # Usar phone del usuario autenticado
                    company_id = payload.get('company_id')
            except:
                pass  # Si falla, continuar con método fallback
        
        # Fallback si no está autenticado
        if not company_id:
            company_id = get_company_id_from_request()
        
        if not products or len(products) == 0:
            return jsonify({'error': 'No se proporcionaron productos'}), 400
        
        # Validar que vendor_phone esté presente
        if not vendor_phone:
            return jsonify({'error': 'El número de teléfono del vendedor es requerido'}), 400
        
        # Generar ID único
        share_id = generate_share_id()
        now = datetime.now().isoformat()
        expires = (datetime.now() + timedelta(days=7)).isoformat()
        
        # Guardar vendor_phone en el payload junto con los productos
        payload_data = {
            'products': products,
            'vendor_phone': vendor_phone,
            'dynamic': dynamic
        }
        
        # Log para verificar que se guarda correctamente
        print(f"DEBUG: Creando share con vendor_phone: {vendor_phone}")
        
        # Guardar en SQLite
        conn = get_db()
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO shares (id, company_id, creator_phone, payload, created_at, expires_at, views) VALUES (?,?,?,?,?,?,0)",
            (share_id, company_id, creator_phone, json.dumps(payload_data), now, expires)
        )
        conn.commit()
        conn.close()
        
        # Crear URL del share
        share_url = f"{SHARE_LINK_BASE}/share/{share_id}"
        
        return jsonify({
            'success': True,
            'share_id': share_id,
            'share_url': share_url,
            'products_count': len(products)
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/share/<share_id>', methods=['GET'])
def get_share(share_id):
    """Obtiene información de un share (SQLite)"""
    conn = get_db()
    cur = conn.cursor()
    row = cur.execute("SELECT * FROM shares WHERE id=?", (share_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Share no encontrado'}), 404
    # incrementar vistas
    cur.execute("UPDATE shares SET views = COALESCE(views,0)+1 WHERE id=?", (share_id,))
    conn.commit()
    payload = json.loads(row['payload'])
    share = {
        'id': row['id'],
        'products': payload.get('products', []),
        'created_at': row['created_at'],
        'expires_at': row['expires_at'],
        'views': (row['views'] or 0) + 1,
        'dynamic': payload.get('dynamic', False),  # Indicar si es dinámico
        'creator_phone': row['creator_phone']  # Teléfono del creador para shares dinámicos
    }
    conn.close()
    return jsonify({'success': True, 'share': share})

@app.route('/share/<share_id>')
def share_gallery(share_id):
    """Muestra la galería de productos compartidos (SQLite) - Redirige a web_demo.html con share_id"""
    conn = get_db()
    cur = conn.cursor()
    # Primero buscar el share solo por id para obtener su company_id
    # (Los clientes externos no tienen forma de conocer el company_id)
    row = cur.execute("SELECT * FROM shares WHERE id=?", (share_id,)).fetchone()
    if not row:
        conn.close()
        return render_template_string("""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Link No Encontrado - Shopper App</title>
            <style>
                body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
                .error { color: #d32f2f; }
            </style>
        </head>
        <body>
            <h1 class="error">Link No Encontrado</h1>
            <p>Este link ha expirado o no existe.</p>
        </body>
        </html>
        """), 404
    
    # Obtener company_id del share encontrado
    company_id = row['company_id']
    
    payload = json.loads(row['payload'])
    products = payload.get('products', [])
    
    # Verificar expiración
    expires_at = datetime.fromisoformat(row['expires_at'])
    if datetime.now() > expires_at:
        return render_template_string("""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Link Expirado - Shopper App</title>
            <style>
                body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
                .error { color: #d32f2f; }
            </style>
        </head>
        <body>
            <h1 class="error">Link Expirado</h1>
            <p>Este link ya no está disponible.</p>
        </body>
        </html>
        """), 410
    
    # Incrementar contador de vistas
    cur.execute("UPDATE shares SET views = COALESCE(views,0)+1 WHERE id=?", (share_id,))
    
    # Capturar/actualizar cliente que ve el link
    # Intentar obtener datos del cliente desde headers o query params
    customer_phone = request.args.get('phone') or request.headers.get('X-Phone', '')
    customer_name = request.args.get('name') or request.headers.get('X-Name', '')
    customer_email = request.args.get('email') or request.headers.get('X-Email', '')
    
    # Variables para pasar al template
    detected_customer_name = None
    detected_customer_phone = None
    
    if customer_phone:
        phone_normalized = ''.join(filter(str.isdigit, customer_phone))
        if len(phone_normalized) >= 8:
            now = datetime.now().isoformat()
            # Verificar si cliente existe
            existing_customer = cur.execute(
                "SELECT id, name FROM customers WHERE phone=? AND company_id=?", (phone_normalized, company_id)
            ).fetchone()
            
            if existing_customer:
                # Cliente existe - usar su nombre
                detected_customer_name = existing_customer['name']
                detected_customer_phone = phone_normalized
                # Actualizar última vista
                cur.execute(
                    "UPDATE customers SET last_view_at=?, name=COALESCE(?, name), email=COALESCE(?, email) WHERE phone=?",
                    (now, customer_name if customer_name else None, customer_email if customer_email else None, phone_normalized)
                )
            else:
                # Crear nuevo cliente
                customer_id = str(uuid.uuid4())[:12]
                cur.execute(
                    """INSERT INTO customers (id, name, phone, email, first_view_at, last_view_at, created_at, company_id)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (customer_id, customer_name if customer_name else None, phone_normalized, customer_email if customer_email else None, now, now, now, company_id)
                )
                detected_customer_name = customer_name
                detected_customer_phone = phone_normalized
    else:
        # Si no hay teléfono en la request, intentar obtener desde cookies/localStorage
        # (Esto se manejará en el frontend con JavaScript)
        pass
    
    conn.commit()
    admin_number = resolve_admin_number_for_share(row)
    
    # Intentar obtener usuario autenticado si hay token JWT
    user_name = None
    user_phone = None
    auth_token = request.headers.get('Authorization', '').replace('Bearer ', '').strip()
    if not auth_token:
        # Intentar desde cookie
        cookies = request.headers.get('Cookie', '').split(';')
        for cookie in cookies:
            if 'auth_token' in cookie:
                try:
                    auth_token = cookie.split('=')[1].strip()
                except:
                    pass
    
    if auth_token:
        try:
            payload = verify_jwt_token(auth_token)
            if payload:
                user_phone = payload.get('user_id')
                user_company_id = payload.get('company_id')
                # Verificar que el usuario pertenece a la misma compañía del share
                if user_company_id == company_id:
                    user_row = cur.execute(
                        "SELECT name, phone FROM users WHERE phone=? AND company_id=?",
                        (user_phone, user_company_id)
                    ).fetchone()
                    if user_row:
                        user_name = user_row['name'] or user_row['phone']
        except:
            pass
    
    conn.close()
    
    # Renderizar galería
    return render_template_string(GALLERY_TEMPLATE, 
                                  products=products, 
                                  share_id=share_id, 
                                  admin_number=admin_number,
                                  user_name=user_name or '',
                                  user_phone=user_phone or '',
                                  customer_name=detected_customer_name or '',
                                  customer_phone=detected_customer_phone or '')

@app.route('/api/order', methods=['POST'])
def create_order():
    """Recibe pedido del cliente y envía a WhatsApp del administrador"""
    order_id = None  # Inicializar para evitar errores en except
    try:
        data = request.json
        share_id = data.get('share_id')
        selected_products = data.get('selected_products', [])
        customer_name = data.get('customer_name', '').strip()  # Nombre del comprador
        customer_phone = data.get('customer_phone', '').strip()
        
        if not share_id:
            return jsonify({'error': 'Share no encontrado'}), 404
        
        # Si no hay nombre, usar teléfono como fallback
        if not customer_name:
            if customer_phone:
                # Normalizar teléfono (solo dígitos) para usar como nombre
                phone_normalized = ''.join(filter(str.isdigit, customer_phone))
                if phone_normalized:
                    customer_name = phone_normalized
                else:
                    customer_name = customer_phone
            else:
                return jsonify({'error': 'El nombre o teléfono del comprador es requerido'}), 400
        
        # Cargar share primero solo por id para obtener su company_id
        # (Los clientes externos no tienen forma de conocer el company_id)
        conn = get_db()
        cur = conn.cursor()
        row = cur.execute("SELECT * FROM shares WHERE id=?", (share_id,)).fetchone()
        if not row:
            conn.close()
            return jsonify({'error': 'Share no encontrado'}), 404
        
        # Obtener company_id del share encontrado
        company_id = row['company_id']
        if not selected_products or len(selected_products) == 0:
            conn.close()
            return jsonify({'error': 'No se seleccionaron productos'}), 400
        
        payload = json.loads(row['payload'])
        all_products = payload.get('products', [])
        
        # Filtrar productos seleccionados
        selected = [p for p in all_products if str(p.get('id')) in [str(sp) for sp in selected_products]]
        
        if not selected:
            conn.close()
            return jsonify({'error': 'Productos no encontrados'}), 400
        
        # Obtener vendor_phone del payload del share (configurado por el usuario)
        vendor_phone = payload.get('vendor_phone')
        
        # Log para debugging
        print(f"DEBUG: Share payload keys: {list(payload.keys())}")
        print(f"DEBUG: vendor_phone from payload: {vendor_phone}")
        print(f"DEBUG: customer_phone recibido: {customer_phone}")
        
        # Si no hay vendor_phone en el payload, el share es antiguo (creado antes de esta funcionalidad)
        # NO usar fallback porque puede devolver el número del cliente
        if not vendor_phone:
            print("ERROR: Share antiguo sin vendor_phone. El usuario debe crear un nuevo share después de configurar el número.")
            conn.close()
            return jsonify({
                'error': 'Este link de productos fue creado antes de configurar el número del vendedor. Por favor, crea un nuevo link compartiendo los productos nuevamente desde la aplicación.'
            }), 400
        
        # Usar vendor_phone configurado
        admin_for_share = vendor_phone
        print(f"✅ Usando vendor_phone configurado: {admin_for_share}")
        
        creator_phone = row['creator_phone'] if row else None
        
        # Normalizar números para comparación
        customer_phone_normalized = ''.join(filter(str.isdigit, customer_phone)) if customer_phone else ''
        admin_for_share_normalized = ''.join(filter(str.isdigit, str(admin_for_share))) if admin_for_share else ''
        
        # Validación crítica: asegurar que NO se use el número del cliente
        if admin_for_share_normalized == customer_phone_normalized and customer_phone_normalized:
            print(f"ERROR CRÍTICO: admin_for_share ({admin_for_share}) es igual al customer_phone ({customer_phone})")
            return jsonify({'error': 'Error de configuración: el número del vendedor no puede ser el mismo que el del cliente. Por favor, configura un número diferente en Configuración.'}), 400
        
        # Calcular total
        total = sum(float(p.get('finalPrice', 0)) for p in selected)
        
        # Crear order_id lo antes posible para evitar errores
        order_id = str(uuid.uuid4())[:12]
        
        # Log para debugging (solo en desarrollo)
        print(f"DEBUG: Pedido {order_id} - admin_for_share: {admin_for_share}, creator_phone: {creator_phone}, customer_phone: {customer_phone}, company_id: {company_id}")
        now = datetime.now().isoformat()
        
        cur.execute(
            """INSERT INTO orders 
            (id, company_id, share_id, creator_phone, admin_phone, customer_name, selected_products, total_amount, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)""",
            (
                order_id,
                company_id,
                share_id,
                creator_phone,
                admin_for_share,
                customer_name,
                json.dumps(selected),
                total,
                now
            )
        )
        
        # Capturar/actualizar cliente que hace el pedido
        customer_phone = data.get('customer_phone', '').strip()
        customer_email = data.get('customer_email', '').strip()
        
        if customer_name:  # Si hay nombre, intentar crear/actualizar cliente
            phone_normalized = customer_phone if customer_phone else None
            if phone_normalized:
                phone_normalized = ''.join(filter(str.isdigit, phone_normalized))
                if len(phone_normalized) < 8:
                    phone_normalized = None
            
            if phone_normalized or customer_name:
                # Buscar cliente existente por teléfono o nombre
                existing = None
                if phone_normalized:
                    existing = cur.execute(
                        "SELECT id, total_orders, total_spent FROM customers WHERE phone=? AND company_id=?",
                        (phone_normalized, company_id)
                    ).fetchone()
                else:
                    # Buscar por nombre si no hay teléfono
                    existing = cur.execute(
                        "SELECT id, total_orders, total_spent FROM customers WHERE name=? AND phone IS NULL AND company_id=? LIMIT 1",
                        (customer_name, company_id)
                    ).fetchone()
                
                if existing:
                    # Actualizar cliente existente
                    new_total_orders = (existing['total_orders'] or 0) + 1
                    new_total_spent = (existing['total_spent'] or 0) + total
                    cur.execute(
                        """UPDATE customers 
                           SET total_orders=?, total_spent=?, last_view_at=?, 
                               name=COALESCE(?, name), email=COALESCE(?, email)
                           WHERE id=?""",
                        (new_total_orders, new_total_spent, now, customer_name, customer_email if customer_email else None, existing['id'])
                    )
                else:
                    # Crear nuevo cliente
                    customer_id = str(uuid.uuid4())[:12]
                    cur.execute(
                        """INSERT INTO customers (id, company_id, name, phone, email, first_view_at, last_view_at, total_orders, total_spent, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)""",
                        (customer_id, company_id, customer_name, phone_normalized, customer_email if customer_email else None, now, now, total, now)
                    )
        
        conn.commit()
        conn.close()

        # Crear mensaje para WhatsApp
        message = "🛍️ *NUEVO PEDIDO*\n\n"
        message += f"👤 Cliente: *{customer_name}*\n"
        message += f"Pedido ID: {order_id}\n\n"
        message += "*Productos Seleccionados:*\n\n"
        
        for product in selected:
            message += f"• *{product.get('category', 'General')}*\n"
            message += f"  Precio: ${product.get('finalPrice', 0):.2f}\n"
            if product.get('timestamp'):
                message += f"  Fecha: {product.get('timestamp')}\n"
            message += "\n"
        
        message += f"\n💰 *TOTAL: ${total:.2f}*\n"
        message += "\n📞 Cliente espera confirmación"
        
        # Enviar a WhatsApp Business API
        try:
            payload = {
                "phone": admin_for_share,
                "message": message
            }
            response = requests.post(WHATSAPP_API_URL, json=payload, timeout=10)
            
            if response.status_code == 200:
                return jsonify({
                    'success': True,
                    'message': 'Pedido enviado correctamente al administrador',
                    'whatsapp_sent': True,
                    'order_id': order_id
                })
            else:
                # Si falla WhatsApp API, devolver URL de WhatsApp Web
                whatsapp_url = f"https://wa.me/{admin_for_share}?text={requests.utils.quote(message)}"
                return jsonify({
                    'success': True,
                    'message': 'Abre WhatsApp para enviar el pedido',
                    'whatsapp_url': whatsapp_url,
                    'whatsapp_sent': False,
                    'order_id': order_id
                })
        except Exception as e:
            # Fallback a WhatsApp Web
            whatsapp_url = f"https://wa.me/{admin_for_share}?text={requests.utils.quote(message)}"
            return jsonify({
                'success': True,
                'message': 'Abre WhatsApp para enviar el pedido',
                'whatsapp_url': whatsapp_url,
                'whatsapp_sent': False,
                'order_id': order_id
            })
    
    except Exception as e:
        error_msg = str(e)
        print(f"ERROR en create_order: {error_msg}")
        if order_id:
            return jsonify({'error': error_msg, 'order_id': order_id}), 500
        return jsonify({'error': error_msg}), 500

# ----- Perfiles -----
@app.route('/api/profile', methods=['POST'])
def upsert_profile():
    try:
        data = request.json or {}
        phone = str(data.get('phone', '')).strip()
        name = str(data.get('name', '')).strip()
        admin_phone = str(data.get('admin_phone', '')).strip() or ADMIN_WHATSAPP_NUMBER
        pass_hash = data.get('pass_hash')  # opcional (sha-256)
        if not phone:
            return jsonify({'error': 'phone requerido'}), 400
        conn = get_db()
        cur = conn.cursor()
        now = datetime.now().isoformat()
        cur.execute("""
            INSERT INTO users(phone, name, admin_phone, pass_hash, created_at)
            VALUES(?,?,?,?,?)
            ON CONFLICT(phone) DO UPDATE SET
                name=excluded.name,
                admin_phone=excluded.admin_phone,
                pass_hash=COALESCE(excluded.pass_hash, users.pass_hash)
        """, (phone, name, admin_phone, pass_hash, now))
        conn.commit()
        conn.close()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/profile/<phone>', methods=['GET'])
def get_profile(phone):
    try:
        conn = get_db()
        cur = conn.cursor()
        row = cur.execute("SELECT phone, name, admin_phone, created_at FROM users WHERE phone=?", (phone,)).fetchone()
        conn.close()
        if not row:
            return jsonify({'error': 'not_found'}), 404
        return jsonify({'success': True, 'profile': dict(row)})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== COMPANY & LICENSE ENDPOINTS ====================

@app.route('/api/company/create', methods=['POST'])
@require_auth
def create_company():
    """Crea compañía automáticamente para el admin principal"""
    try:
        data = request.json or {}
        user_id = request.current_user['user_id']
        name = data.get('name', f'Compañía de {user_id}')
        license_type = data.get('license_type', 'basic')
        
        if license_type not in ['basic', 'pro', 'enterprise']:
            return jsonify({'error': 'Tipo de licencia inválido'}), 400
        
        # Obtener configuración de licencia
        license_config = get_license_config(license_type)
        
        # Crear compañía (company_id = phone del admin)
        company_id = user_id
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar si ya existe
        existing = cur.execute(
            "SELECT id FROM company WHERE id=?", (company_id,)
        ).fetchone()
        
        if existing:
            conn.close()
            return jsonify({'error': 'Compañía ya existe', 'code': 'COMPANY_EXISTS'}), 400
        
        now = datetime.now().isoformat()
        
        # Crear compañía
        cur.execute("""
            INSERT INTO company (
                id, name, owner_phone, license_type, max_users, 
                current_users, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 1, 'active', ?, ?)
        """, (
            company_id, name, user_id, license_type, 
            license_config['max_users'], now, now
        ))
        
        # Crear licencia
        license_id = str(uuid.uuid4())[:12]
        expires_at = (datetime.now() + timedelta(days=30)).isoformat()
        
        cur.execute("""
            INSERT INTO licenses (
                id, company_id, license_type, max_users,
                commission_percentage, commission_fixed, currency,
                created_at, expires_at, is_active, payment_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')
        """, (
            license_id, company_id, license_type, license_config['max_users'],
            license_config['commission_percentage'], 
            license_config['commission_fixed'],
            'USD', now, expires_at
        ))
        
        # Actualizar usuario como owner
        cur.execute("""
            UPDATE users SET role='owner', company_id=?
            WHERE phone=? AND (company_id IS NULL OR company_id='default')
        """, (company_id, user_id))
        
        # Registrar en historial
        history_id = str(uuid.uuid4())[:12]
        cur.execute("""
            INSERT INTO license_history (
                id, company_id, license_id, action,
                to_license_type, performed_by, created_at
            ) VALUES (?, ?, ?, 'created', ?, ?, ?)
        """, (history_id, company_id, license_id, license_type, user_id, now))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'company': {
                'id': company_id,
                'name': name,
                'license_type': license_type,
                'max_users': license_config['max_users']
            }
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/company/invite-user', methods=['POST'])
@require_auth
def invite_user():
    """Admin invita un usuario a su compañía"""
    try:
        data = request.json or {}
        company_id = request.current_user['company_id']
        admin_id = request.current_user['user_id']
        
        invite_email = data.get('email')
        invite_phone = data.get('phone')
        
        if not invite_email and not invite_phone:
            return jsonify({'error': 'Email o teléfono requerido', 'code': 'MISSING_IDENTIFIER'}), 400
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar límite de licencia
        company = cur.execute("""
            SELECT max_users, current_users FROM company WHERE id=?
        """, (company_id,)).fetchone()
        
        if not company:
            conn.close()
            return jsonify({'error': 'Compañía no encontrada'}), 404
        
        if company['current_users'] >= company['max_users']:
            conn.close()
            return jsonify({
                'error': f'Límite de licencia alcanzado ({company["max_users"]} usuarios)',
                'code': 'LICENSE_LIMIT_REACHED',
                'current': company['current_users'],
                'max': company['max_users']
            }), 400
        
        # Verificar si usuario ya está en la compañía
        identifier = invite_email or invite_phone
        existing = None
        
        if invite_email:
            existing = cur.execute(
                "SELECT phone FROM users WHERE email=? AND company_id=?",
                (invite_email.lower(), company_id)
            ).fetchone()
        elif invite_phone:
            phone_digits = ''.join(filter(str.isdigit, invite_phone))
            existing = cur.execute(
                "SELECT phone FROM users WHERE phone=? AND company_id=?",
                (phone_digits, company_id)
            ).fetchone()
        
        if existing:
            conn.close()
            return jsonify({
                'error': 'Usuario ya está en esta compañía',
                'code': 'USER_EXISTS'
            }), 400
        
        # Generar token de invitación
        invitation_token = secrets.token_urlsafe(32)
        expires_at = (datetime.now() + timedelta(days=7)).isoformat()
        
        # Crear registro de usuario pendiente
        phone_normalized = ''.join(filter(str.isdigit, invite_phone)) if invite_phone else None
        
        if not phone_normalized:
            # Generar phone temporal si solo hay email
            phone_normalized = f"invite_{str(uuid.uuid4())[:8]}"
        
        cur.execute("""
            INSERT INTO users (
                phone, company_id, email, role, invited_by,
                invitation_token, invitation_expires_at, status, created_at
            ) VALUES (?, ?, ?, 'seller', ?, ?, ?, 'pending', ?)
        """, (
            phone_normalized, company_id, invite_email.lower() if invite_email else None,
            admin_id, invitation_token, expires_at, datetime.now().isoformat()
        ))
        
        # Incrementar contador
        cur.execute("""
            UPDATE company SET current_users = current_users + 1 WHERE id=?
        """, (company_id,))
        
        conn.commit()
        conn.close()
        
        # Generar link de invitación
        invite_link = f"{SHARE_LINK_BASE}/accept-invitation?token={invitation_token}"
        
        return jsonify({
            'success': True,
            'invitation_token': invitation_token,
            'invite_link': invite_link,
            'expires_at': expires_at
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/company/accept-invitation', methods=['POST'])
def accept_invitation():
    """Usuario acepta invitación y completa registro"""
    try:
        data = request.json or {}
        token = data.get('token')
        name = data.get('name')
        password = data.get('password')
        
        if not token or not name or not password:
            return jsonify({
                'error': 'Token, nombre y contraseña requeridos',
                'code': 'MISSING_DATA'
            }), 400
        
        if len(password) < 4:
            return jsonify({
                'error': 'La contraseña debe tener al menos 4 caracteres',
                'code': 'INVALID_PASSWORD'
            }), 400
        
        conn = get_db()
        cur = conn.cursor()
        
        # Buscar invitación
        user = cur.execute("""
            SELECT phone, company_id, invitation_token, invitation_expires_at, status
            FROM users 
            WHERE invitation_token=? AND status='pending'
        """, (token,)).fetchone()
        
        if not user:
            conn.close()
            return jsonify({'error': 'Invitación no encontrada', 'code': 'INVITATION_NOT_FOUND'}), 404
        
        # Verificar expiración
        expires_at = datetime.fromisoformat(user['invitation_expires_at'])
        if datetime.now() > expires_at:
            conn.close()
            return jsonify({'error': 'Invitación expirada', 'code': 'INVITATION_EXPIRED'}), 400
        
        # Hashear password
        password_hash = hash_password(password)
        
        # Actualizar usuario
        cur.execute("""
            UPDATE users 
            SET name=?, password_hash=?, status='active',
                invitation_token=NULL, invitation_expires_at=NULL
            WHERE phone=? AND company_id=?
        """, (name, password_hash, user['phone'], user['company_id']))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'message': 'Invitación aceptada. Ahora puedes iniciar sesión.'
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== END COMPANY & LICENSE ENDPOINTS ====================

@app.route('/api/profile/register', methods=['POST'])
def register_user():
    """
    Registro de usuario (NUEVO SISTEMA)
    - Crea usuario con password_hash (no PIN)
    - Crea compañía automáticamente ligada al admin
    - Crea licencia básica por defecto
    """
    try:
        data = request.json or {}
        email = data.get('email', '').strip().lower()
        name = str(data.get('name', '')).strip()
        phone = str(data.get('phone', '')).strip()  # Opcional ahora
        admin_phone = str(data.get('admin_phone', '')).strip()  # Opcional ahora
        password = data.get('password', '').strip() if data.get('password') else None
        pin = data.get('pin', '').strip() if data.get('pin') else None  # Soporte legacy
        
        # Validar campos requeridos
        if not email:
            return jsonify({
                'success': False,
                'error': 'El email es requerido',
                'code': 'MISSING_EMAIL'
            }), 400
        
        # Validar formato de email
        if '@' not in email or '.' not in email:
            return jsonify({
                'success': False,
                'error': 'Email inválido',
                'code': 'INVALID_EMAIL'
            }), 400
        
        if not name:
            return jsonify({
                'success': False,
                'error': 'El nombre es requerido',
                'code': 'MISSING_NAME'
            }), 400
        
        # Validar password o pin (soporte legacy)
        if not password and not pin:
            return jsonify({
                'success': False,
                'error': 'La contraseña es requerida',
                'code': 'MISSING_PASSWORD'
            }), 400
        
        password_to_use = password or pin
        if len(password_to_use) < 4:
            return jsonify({
                'success': False,
                'error': 'La contraseña debe tener al menos 4 caracteres',
                'code': 'INVALID_PASSWORD'
            }), 400
        
        # Normalizar teléfonos (opcionales)
        phone_normalized = ''.join(filter(str.isdigit, phone)) if phone else None
        admin_phone_normalized = ''.join(filter(str.isdigit, admin_phone)) if admin_phone else None
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar si email ya existe (email es único globalmente)
        existing = cur.execute(
            "SELECT email, company_id FROM users WHERE email=?", (email,)
        ).fetchone()
        
        if existing:
            conn.close()
            return jsonify({
                'success': False,
                'error': 'Este email ya está registrado. ¿Ya tienes cuenta?',
                'code': 'EMAIL_EXISTS'
            }), 409
        
        # Crear compañía automáticamente (company_id basado en email)
        # Usar dominio del email o los primeros caracteres del email
        company_id = email.split('@')[0][:12] if '@' in email else email[:12]  # Usar parte local del email
        company_name = data.get('company_name', name) or name
        
        # Verificar si compañía ya existe
        existing_company = cur.execute(
            "SELECT id FROM company WHERE id=?", (company_id,)
        ).fetchone()
        
        now = datetime.now().isoformat()
        license_type = data.get('license_type', 'basic')
        license_config = get_license_config(license_type)
        
        if not existing_company:
            # Crear compañía
            cur.execute("""
                INSERT INTO company (
                    id, name, owner_phone, license_type, max_users,
                    current_users, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 1, 'active', ?, ?)
            """, (
                company_id, company_name, phone_normalized, license_type,
                license_config['max_users'], now, now
            ))
            
            # Crear licencia
            license_id = str(uuid.uuid4())[:12]
            expires_at = (datetime.now() + timedelta(days=30)).isoformat()
            
            cur.execute("""
                INSERT INTO licenses (
                    id, company_id, license_type, max_users,
                    commission_percentage, commission_fixed, currency,
                    created_at, expires_at, is_active, payment_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')
            """, (
                license_id, company_id, license_type, license_config['max_users'],
                license_config['commission_percentage'],
                license_config['commission_fixed'],
                'USD', now, expires_at
            ))
            
            # Registrar en historial
            history_id = str(uuid.uuid4())[:12]
            cur.execute("""
                INSERT INTO license_history (
                    id, company_id, license_id, action,
                    to_license_type, performed_by, created_at
                ) VALUES (?, ?, ?, 'created', ?, ?, ?)
            """, (history_id, company_id, license_id, license_type, phone_normalized, now))
        
        # Hash password con bcrypt
        password_hash = hash_password(password_to_use)
        
        # Si hay pin (legacy), guardar también en pass_hash para migración
        pass_hash = None
        if pin:
            pass_hash = hashlib.sha256(pin.encode('utf-8')).hexdigest()
        
        # Crear usuario como owner (email es PRIMARY KEY)
        cur.execute(
            """INSERT INTO users (
                email, company_id, name, phone, admin_phone, 
                password_hash, pass_hash, role, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'owner', 'active', ?)""",
            (email, company_id, name, phone_normalized,
             admin_phone_normalized, password_hash, pass_hash, now)
        )
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'message': 'Usuario registrado correctamente. Compañía creada automáticamente.',
            'profile': {
                'phone': phone_normalized,
                'name': name,
                'email': email,
                'admin_phone': admin_phone_normalized,
                'company_id': company_id,
                'role': 'owner'
            },
            'company': {
                'id': company_id,
                'name': company_name,
                'license_type': license_type
            }
        }), 201
        
    except sqlite3.IntegrityError:
        return jsonify({
            'success': False,
            'error': 'Este número ya está registrado',
            'code': 'PHONE_EXISTS'
        }), 409
    except Exception as e:
        return jsonify({
            'success': False,
            'error': f'Error al registrar usuario: {str(e)}',
            'code': 'SERVER_ERROR'
        }), 500

@app.route('/api/profile/update', methods=['PUT'])
def update_profile():
    """
    Actualiza perfil existente
    - Requiere que el teléfono exista
    - Permite cambiar nombre, admin_phone, PIN
    """
    try:
        data = request.json or {}
        phone = str(data.get('phone', '')).strip()
        name = data.get('name')
        admin_phone = data.get('admin_phone')
        pin = data.get('pin', '').strip() if data.get('pin') else None
        
        if not phone:
            return jsonify({
                'success': False,
                'error': 'El teléfono es requerido',
                'code': 'MISSING_PHONE'
            }), 400
        
        # Normalizar teléfono
        phone_digits = ''.join(filter(str.isdigit, phone))
        if len(phone_digits) < 8:
            return jsonify({
                'success': False,
                'error': 'Teléfono inválido',
                'code': 'INVALID_PHONE'
            }), 400
        
        phone_normalized = phone_digits
        
        conn = get_db()
        cur = conn.cursor()
        
        company_id = get_company_id_from_request()
        
        # Verificar que existe en esta empresa
        existing = cur.execute(
            "SELECT phone FROM users WHERE phone=? AND company_id=?", (phone_normalized, company_id)
        ).fetchone()
        
        if not existing:
            conn.close()
            return jsonify({
                'success': False,
                'error': 'Usuario no encontrado. Debes registrarte primero.',
                'code': 'USER_NOT_FOUND'
            }), 404
        
        # Construir query de actualización
        updates = []
        params = []
        
        if name is not None:
            updates.append("name = ?")
            params.append(str(name).strip())
        
        if admin_phone is not None:
            admin_digits = ''.join(filter(str.isdigit, admin_phone))
            if len(admin_digits) >= 8:
                updates.append("admin_phone = ?")
                params.append(admin_digits)
            else:
                conn.close()
                return jsonify({
                    'success': False,
                    'error': 'Teléfono del administrador inválido',
                    'code': 'INVALID_ADMIN_PHONE'
                }), 400
        
        if pin is not None:
            if len(pin) < 4:
                conn.close()
                return jsonify({
                    'success': False,
                    'error': 'El PIN debe tener al menos 4 caracteres',
                    'code': 'INVALID_PIN'
                }), 400
            pin_hash = hashlib.sha256(pin.encode('utf-8')).hexdigest()
            updates.append("pass_hash = ?")
            params.append(pin_hash)
        
        if not updates:
            conn.close()
            return jsonify({
                'success': False,
                'error': 'No hay campos para actualizar',
                'code': 'NO_UPDATES'
            }), 400
        
        # Ejecutar actualización
        params.extend([phone_normalized, company_id])
        query = f"UPDATE users SET {', '.join(updates)} WHERE phone = ? AND company_id = ?"
        cur.execute(query, params)
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'message': 'Perfil actualizado correctamente'
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': f'Error al actualizar perfil: {str(e)}',
            'code': 'SERVER_ERROR'
        }), 500

# ----- Productos -----
@app.route('/api/products', methods=['POST'])
def save_product():
    """Guarda un producto en la base de datos"""
    try:
        data = request.json or {}
        product_id = data.get('id')
        creator_phone = data.get('creator_phone')
        image_uri = data.get('image')  # Base64 o URI
        base_price = data.get('basePrice', 0)
        final_price = data.get('finalPrice', 0)
        category = data.get('category', 'General')
        timestamp = data.get('timestamp')
        
        if not product_id:
            return jsonify({'error': 'ID de producto requerido'}), 400
        
        company_id = get_company_id_from_request()
        conn = get_db()
        cur = conn.cursor()
        now = datetime.now().isoformat()
        
        cur.execute("""
            INSERT INTO products(id, company_id, creator_phone, image_uri, base_price, final_price, category, timestamp, created_at)
            VALUES(?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
                image_uri=excluded.image_uri,
                base_price=excluded.base_price,
                final_price=excluded.final_price,
                category=excluded.category,
                timestamp=excluded.timestamp
        """, (product_id, company_id, creator_phone, image_uri, base_price, final_price, category, timestamp, now))
        
        conn.commit()
        conn.close()
        
        return jsonify({'success': True, 'product_id': product_id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/products', methods=['GET'])
def get_products():
    """Obtiene todos los productos de un usuario"""
    try:
        company_id = get_company_id_from_request()
        creator_phone = request.args.get('creator_phone')
        
        conn = get_db()
        cur = conn.cursor()
        
        if creator_phone:
            rows = cur.execute("""
                SELECT p.*, u.name as creator_name
                FROM products p
                LEFT JOIN users u ON p.creator_phone = u.phone AND p.company_id = u.company_id
                WHERE p.creator_phone = ? AND p.company_id = ?
                ORDER BY p.created_at DESC
            """, (creator_phone, company_id)).fetchall()
        else:
            rows = cur.execute("""
                SELECT p.*, u.name as creator_name
                FROM products p
                LEFT JOIN users u ON p.creator_phone = u.phone AND p.company_id = u.company_id
                WHERE p.company_id = ?
                ORDER BY p.created_at DESC
            """, (company_id,)).fetchall()
        
        products = []
        for row in rows:
            products.append({
                'id': row['id'],
                'creator_phone': row['creator_phone'],
                'creator_name': row['creator_name'],
                'image': row['image_uri'],  # Incluir imagen
                'image_uri': row['image_uri'],  # Alias para compatibilidad
                'basePrice': row['base_price'],
                'base_price': row['base_price'],  # Alias para compatibilidad
                'finalPrice': row['final_price'],
                'final_price': row['final_price'],  # Alias para compatibilidad
                'category': row['category'],
                'timestamp': row['timestamp'],
                'created_at': row['created_at']
            })
        
        conn.close()
        return jsonify({'success': True, 'products': products})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ----- Admin Endpoints -----
@app.route('/admin.html')
def admin_dashboard():
    """Dashboard de administración"""
    return send_from_directory(WEB_DIR, 'admin.html')

@app.route('/api/admin/stats', methods=['GET'])
@require_auth
def admin_stats():
    """Obtiene estadísticas generales para el admin (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        # Total usuarios
        total_users = cur.execute("SELECT COUNT(*) as count FROM users WHERE company_id=?", (company_id,)).fetchone()['count']
        
        # Total productos (suma de productos en todos los shares)
        all_shares = cur.execute("SELECT payload FROM shares WHERE company_id=?", (company_id,)).fetchall()
        total_products = 0
        for share in all_shares:
            try:
                payload = json.loads(share['payload'])
                total_products += len(payload.get('products', []))
            except:
                pass
        
        # También contar productos individuales
        product_count = cur.execute("SELECT COUNT(*) as count FROM products WHERE company_id=?", (company_id,)).fetchone()['count']
        total_products = max(total_products, product_count)
        
        # Total shares
        total_shares = cur.execute("SELECT COUNT(*) as count FROM shares WHERE company_id=?", (company_id,)).fetchone()['count']
        
        # Total pedidos
        total_orders = cur.execute("SELECT COUNT(*) as count FROM orders WHERE company_id=?", (company_id,)).fetchone()['count']
        pending_orders = cur.execute("SELECT COUNT(*) as count FROM orders WHERE company_id=? AND status='pending'", (company_id,)).fetchone()['count']
        
        # Valor total de pedidos
        total_amount_result = cur.execute("SELECT SUM(total_amount) as total FROM orders WHERE company_id=? AND status='pending'", (company_id,)).fetchone()
        total_pending_amount = float(total_amount_result['total'] or 0)
        
        # Top vendedores
        top_sellers = cur.execute("""
            SELECT creator_phone, COUNT(*) as count, SUM(total_amount) as total
            FROM orders
            WHERE creator_phone IS NOT NULL AND company_id=?
            GROUP BY creator_phone
            ORDER BY count DESC
            LIMIT 5
        """, (company_id,)).fetchall()
        
        conn.close()
        
        return jsonify({
            'success': True,
            'stats': {
                'total_users': total_users,
                'total_products': total_products,
                'total_shares': total_shares,
                'total_orders': total_orders,
                'pending_orders': pending_orders,
                'total_pending_amount': round(total_pending_amount, 2),
                'top_sellers': [dict(row) for row in top_sellers]
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/products', methods=['GET'])
@require_auth
def admin_products():
    """Obtiene todos los productos de la base de datos (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        # Obtener productos de la tabla products
        # Buscar también el share_id si existe una relación
        db_products = cur.execute("""
            SELECT p.*, u.name as creator_name,
                   (SELECT s.id FROM shares s 
                    WHERE s.company_id = p.company_id 
                    AND s.payload LIKE '%' || p.id || '%'
                    ORDER BY s.created_at DESC LIMIT 1) as share_id
            FROM products p
            LEFT JOIN users u ON p.creator_phone = u.phone AND p.company_id = u.company_id
            WHERE p.company_id = ?
            ORDER BY p.created_at DESC
        """, (company_id,)).fetchall()
        
        products_list = []
        for row in db_products:
            # Convertir Row a dict si es necesario
            if isinstance(row, sqlite3.Row):
                row_dict = dict(row)
            else:
                row_dict = row
            
            product_dict = {
                'id': row_dict['id'],
                'creator_phone': row_dict['creator_phone'],
                'creator_name': row_dict.get('creator_name'),
                'category': row_dict['category'],
                'basePrice': row_dict['base_price'],
                'finalPrice': row_dict['final_price'],
                'timestamp': row_dict['timestamp'],
                'image': row_dict['image_uri'],
                'created_at': row_dict['created_at']
            }
            
            # Agregar share_id si existe
            share_id = row_dict.get('share_id')
            if share_id:
                product_dict['share_id'] = share_id
            
            products_list.append(product_dict)
        
        # También incluir productos de shares (para compatibilidad)
        all_shares = cur.execute("""
            SELECT s.id, s.creator_phone, s.created_at, s.views, s.payload,
                   u.name as creator_name
            FROM shares s
            LEFT JOIN users u ON s.creator_phone = u.phone AND s.company_id = u.company_id
            WHERE s.company_id = ?
            ORDER BY s.created_at DESC
        """, (company_id,)).fetchall()
        
        for share in all_shares:
            try:
                payload = json.loads(share['payload'])
                share_products = payload.get('products', [])
                for product in share_products:
                    # Solo agregar si no existe ya en products_list
                    if not any(p['id'] == product.get('id') for p in products_list):
                        products_list.append({
                            'id': product.get('id'),
                            'share_id': share['id'],
                            'creator_phone': share['creator_phone'],
                            'creator_name': share['creator_name'],
                            'category': product.get('category'),
                            'basePrice': product.get('basePrice'),
                            'finalPrice': product.get('finalPrice'),
                            'timestamp': product.get('timestamp'),
                            'image': product.get('image'),
                            'share_created_at': share['created_at'],
                            'share_views': share['views'] or 0
                        })
            except Exception as e:
                print(f"Error parsing share {share['id']}: {e}")
                pass
        
        conn.close()
        return jsonify({'success': True, 'products': products_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/shares', methods=['GET'])
@require_auth
def admin_shares():
    """Obtiene todos los shares con información detallada (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        shares = cur.execute("""
            SELECT s.*, u.name as creator_name
            FROM shares s
            LEFT JOIN users u ON s.creator_phone = u.phone AND s.company_id = u.company_id
            WHERE s.company_id = ?
            ORDER BY s.created_at DESC
        """, (company_id,)).fetchall()
        
        shares_list = []
        for share in shares:
            try:
                payload = json.loads(share['payload'])
                shares_list.append({
                    'id': share['id'],
                    'creator_phone': share['creator_phone'],
                    'creator_name': share['creator_name'],
                    'products_count': len(payload.get('products', [])),
                    'created_at': share['created_at'],
                    'expires_at': share['expires_at'],
                    'views': share['views'] or 0,
                    'share_url': f"{SHARE_LINK_BASE}/share/{share['id']}"
                })
            except:
                pass
        
        conn.close()
        return jsonify({'success': True, 'shares': shares_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/orders', methods=['GET'])
@require_auth
def admin_orders():
    """Obtiene todos los pedidos (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        status_filter = request.args.get('status', 'all')
        
        conn = get_db()
        cur = conn.cursor()
        
        query = """
            SELECT o.*, u.name as creator_name,
                   s.payload as share_payload
            FROM orders o
            LEFT JOIN users u ON o.creator_phone = u.phone AND o.company_id = u.company_id
            LEFT JOIN shares s ON o.share_id = s.id AND o.company_id = s.company_id
            WHERE o.company_id = ?
        """
        params = [company_id]
        
        if status_filter != 'all':
            query += " AND o.status = ?"
            params.append(status_filter)
        
        query += " ORDER BY o.created_at DESC"
        
        orders = cur.execute(query, params).fetchall()
        
        orders_list = []
        for order in orders:
            try:
                # Convertir Row a dict si es necesario
                if isinstance(order, sqlite3.Row):
                    order_dict = dict(order)
                else:
                    order_dict = order
                
                selected_products = json.loads(order_dict['selected_products']) if order_dict.get('selected_products') else []
                share_payload = json.loads(order_dict['share_payload']) if order_dict.get('share_payload') else {}
                
                orders_list.append({
                    'id': order_dict['id'],
                    'share_id': order_dict.get('share_id'),
                    'creator_phone': order_dict.get('creator_phone'),
                    'creator_name': order_dict.get('creator_name'),
                    'admin_phone': order_dict.get('admin_phone'),
                    'customer_name': order_dict.get('customer_name') or 'Sin nombre',
                    'selected_products': selected_products,
                    'total_amount': order_dict.get('total_amount', 0),
                    'status': order_dict.get('status', 'pending'),
                    'created_at': order_dict.get('created_at'),
                    'confirmed_at': order_dict.get('confirmed_at'),
                    'paid_at': order_dict.get('paid_at'),
                    'notes': order_dict.get('notes', ''),
                    'share_url': f"{SHARE_LINK_BASE}/share/{order_dict.get('share_id')}" if order_dict.get('share_id') else None
                })
            except Exception as e:
                import traceback
                print(f"Error parsing order {order_dict.get('id', 'unknown')}: {e}")
                traceback.print_exc()
                pass
        
        conn.close()
        return jsonify({'success': True, 'orders': orders_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/db/info', methods=['GET'])
def db_info():
    """Obtiene información general de la base de datos"""
    try:
        conn = get_db()
        cur = conn.cursor()
        
        # Get all tables
        tables = cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
        table_names = [row[0] for row in tables]
        
        # Get counts
        stats = {
            'total_tables': len(table_names),
            'total_users': 0,
            'total_products': 0,
            'total_shares': 0,
            'total_orders': 0
        }
        
        if 'users' in table_names:
            stats['total_users'] = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if 'products' in table_names:
            stats['total_products'] = cur.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if 'shares' in table_names:
            stats['total_shares'] = cur.execute("SELECT COUNT(*) FROM shares").fetchone()[0]
        if 'orders' in table_names:
            stats['total_orders'] = cur.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
        
        conn.close()
        
        return jsonify({
            'success': True,
            'tables': table_names,
            'stats': stats
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/db/table/<table_name>', methods=['GET'])
def db_table(table_name):
    """Obtiene todos los datos de una tabla específica"""
    try:
        # Security: only allow alphanumeric and underscore
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({
                'success': False,
                'error': 'Nombre de tabla inválido'
            }), 400
        
        conn = get_db()
        cur = conn.cursor()
        
        # Check if table exists
        exists = cur.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
            (table_name,)
        ).fetchone()
        
        if not exists:
            conn.close()
            return jsonify({
                'success': False,
                'error': 'Tabla no encontrada'
            }), 404
        
        # Get all rows
        rows = cur.execute(f"SELECT * FROM {table_name} ORDER BY rowid DESC LIMIT 1000").fetchall()
        
        # Convert to list of dicts
        columns = [description[0] for description in cur.description]
        rows_list = [dict(zip(columns, row)) for row in rows]
        
        conn.close()
        
        return jsonify({
            'success': True,
            'table': table_name,
            'rows': rows_list,
            'count': len(rows_list)
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/admin/customers', methods=['GET'])
@require_auth
def admin_customers():
    """Obtiene todos los clientes/usuarios (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        customers = cur.execute("""
            SELECT * FROM customers 
            WHERE company_id = ?
            ORDER BY last_view_at DESC, created_at DESC
        """, (company_id,)).fetchall()
        
        customers_list = []
        for customer in customers:
            customers_list.append({
                'id': customer['id'],
                'name': customer['name'],
                'phone': customer['phone'],
                'email': customer['email'],
                'first_view_at': customer['first_view_at'],
                'last_view_at': customer['last_view_at'],
                'total_orders': customer['total_orders'],
                'total_spent': customer['total_spent']
            })
        
        conn.close()
        return jsonify({'success': True, 'customers': customers_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/admins', methods=['GET'])
@require_auth
def admin_admins():
    """Obtiene todos los administradores (multi-tenant)"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        admins = cur.execute("""
            SELECT * FROM admins 
            WHERE company_id = ?
            ORDER BY created_at DESC
        """, (company_id,)).fetchall()
        
        users = cur.execute("""
            SELECT phone, name, email, created_at 
            FROM users 
            WHERE admin_phone IS NOT NULL AND admin_phone != '' AND company_id = ?
            ORDER BY created_at DESC
        """, (company_id,)).fetchall()
        
        admins_list = []
        seen_phones = set()
        
        for admin in admins:
            # Convertir Row a dict si es necesario
            if isinstance(admin, sqlite3.Row):
                admin_dict = dict(admin)
            else:
                admin_dict = admin
            
            admins_list.append({
                'phone': admin_dict['phone'],
                'name': admin_dict.get('name', ''),
                'email': admin_dict.get('email', ''),
                'is_active': bool(admin_dict.get('is_active', True)),
                'created_at': admin_dict.get('created_at', '')
            })
            seen_phones.add(admin_dict['phone'])
        
        for user in users:
            # Convertir Row a dict si es necesario
            if isinstance(user, sqlite3.Row):
                user_dict = dict(user)
            else:
                user_dict = user
            
            phone = user_dict['phone']
            if phone not in seen_phones:
                admins_list.append({
                    'phone': phone,
                    'name': user_dict.get('name', ''),
                    'email': user_dict.get('email', ''),
                    'is_active': True,  # Usuarios con admin_phone son considerados activos
                    'created_at': user_dict.get('created_at', '')
                })
                seen_phones.add(phone)
        
        conn.close()
        return jsonify({'success': True, 'admins': admins_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/companies', methods=['GET', 'POST'])
def manage_companies():
    """Gestión de empresas (multi-tenant)"""
    try:
        conn = get_db()
        cur = conn.cursor()
        
        if request.method == 'GET':
            # Listar todas las empresas (futuro: solo super-admin)
            companies = cur.execute("SELECT * FROM company ORDER BY created_at DESC").fetchall()
            companies_list = []
            for comp in companies:
                companies_list.append({
                    'id': comp['id'],
                    'name': comp['name'],
                    'slug': comp['slug'],
                    'domain': comp.get('domain'),
                    'logo_url': comp.get('logo_url'),
                    'created_at': comp['created_at']
                })
            conn.close()
            return jsonify({'success': True, 'companies': companies_list})
        
        elif request.method == 'POST':
            # Crear nueva empresa
            data = request.json or {}
            name = data.get('name', '').strip()
            slug = data.get('slug', '').strip()
            
            if not name:
                conn.close()
                return jsonify({'error': 'El nombre es requerido'}), 400
            
            # Generar slug si no se proporciona
            if not slug:
                import re
                slug = re.sub(r'[^a-z0-9-]', '', name.lower().replace(' ', '-'))
                if not slug:
                    slug = f"company-{str(uuid.uuid4())[:8]}"
            
            # Verificar que slug no exista
            existing = cur.execute("SELECT id FROM company WHERE slug=?", (slug,)).fetchone()
            if existing:
                conn.close()
                return jsonify({'error': 'Este slug ya está en uso'}), 400
            
            # Generar ID único
            company_id = str(uuid.uuid4())[:12]
            now = datetime.now().isoformat()
            
            cur.execute(
                """INSERT INTO company (id, name, slug, domain, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (company_id, name, slug, data.get('domain'), now, now)
            )
            conn.commit()
            conn.close()
            
            return jsonify({
                'success': True,
                'message': 'Empresa creada correctamente',
                'company': {
                    'id': company_id,
                    'name': name,
                    'slug': slug
                }
            }), 201
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/company', methods=['GET', 'PUT'])
@require_auth
def admin_company():
    """Obtiene o actualiza configuración de empresa"""
    try:
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        if request.method == 'GET':
            company = cur.execute("SELECT * FROM company WHERE id=?", (company_id,)).fetchone()
            conn.close()
            
            if company:
                # Convertir Row a dict si es necesario
                if isinstance(company, sqlite3.Row):
                    company_dict = dict(company)
                else:
                    company_dict = company
                
                return jsonify({
                    'success': True,
                    'company': {
                        'id': company_dict['id'],
                        'name': company_dict['name'],
                        'slug': company_dict.get('slug', company_id),
                        'domain': company_dict.get('domain'),
                        'logo_url': company_dict.get('logo_url')
                    }
                })
            else:
                return jsonify({
                    'success': True,
                    'company': {
                        'id': company_id,
                        'name': 'Empresa',
                        'slug': company_id,
                        'logo_url': None
                    }
                })
        
        elif request.method == 'PUT':
            data = request.json or {}
            name = data.get('name')
            logo_data = data.get('logo_data')
            
            if not name:
                conn.close()
                return jsonify({'error': 'El nombre es requerido'}), 400
            
            logo_url = None
            if logo_data:
                import base64
                import os
                logo_dir = os.path.join(os.path.dirname(__file__), 'static', 'images', 'logo')
                os.makedirs(logo_dir, exist_ok=True)
                
                if logo_data.startswith('data:image'):
                    try:
                        header, encoded = logo_data.split(',', 1)
                        ext = header.split('/')[1].split(';')[0]
                        # Normalizar extensión
                        if ext.lower() in ['jpg', 'jpeg']:
                            ext = 'jpeg'
                        elif ext.lower() not in ['png', 'svg', 'gif', 'webp']:
                            ext = 'png'
                        
                        logo_filename = f'company_logo.{ext}'
                        logo_path = os.path.join(logo_dir, logo_filename)
                        
                        # Decodificar y guardar
                        decoded = base64.b64decode(encoded)
                        with open(logo_path, 'wb') as f:
                            f.write(decoded)
                        
                        # Asegurar permisos
                        os.chmod(logo_path, 0o644)
                        
                        logo_url = f'/static/images/logo/{logo_filename}'
                        print(f"✅ Logo guardado: {logo_url} ({len(decoded)} bytes)")
                    except Exception as logo_error:
                        print(f"❌ Error procesando logo: {logo_error}")
                        import traceback
                        traceback.print_exc()
                        conn.close()
                        return jsonify({'error': f'Error al procesar logo: {str(logo_error)}'}), 500
            
            existing = cur.execute("SELECT id FROM company WHERE id=?", (company_id,)).fetchone()
            now = datetime.now().isoformat()
            
            if existing:
                if logo_url:
                    cur.execute(
                        "UPDATE company SET name=?, logo_url=?, updated_at=? WHERE id=?",
                        (name, logo_url, now, company_id)
                    )
                else:
                    cur.execute(
                        "UPDATE company SET name=?, updated_at=? WHERE id=?",
                        (name, now, company_id)
                    )
            else:
                # Crear si no existe
                cur.execute(
                    "INSERT INTO company (id, name, slug, logo_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (company_id, name, company_id, logo_url, now, now)
                )
            
            conn.commit()
            conn.close()
            
            return jsonify({
                'success': True, 
                'message': 'Configuración guardada',
                'company': {
                    'id': company_id,
                    'name': name,
                    'logo_url': logo_url
                }
            })
    
    except Exception as e:
        import traceback
        error_msg = str(e)
        print(f"Error guardando empresa: {error_msg}")
        print(traceback.format_exc())
        return jsonify({'error': f'Error al guardar: {error_msg}'}), 500

@app.route('/api/pin/recovery/request', methods=['POST'])
def pin_recovery_request():
    """Solicita recuperación de PIN mediante email y teléfono"""
    try:
        data = request.json or {}
        email = data.get('email', '').strip().lower()
        phone = data.get('phone', '').strip()
        
        if not email or not phone:
            return jsonify({'error': 'Email y teléfono son requeridos'}), 400
        
        phone_normalized = ''.join(filter(str.isdigit, phone))
        
        if len(phone_normalized) < 8:
            return jsonify({'error': 'Teléfono inválido'}), 400
        
        conn = get_db()
        cur = conn.cursor()
        
        user = cur.execute(
            "SELECT * FROM users WHERE phone=?",
            (phone_normalized,)
        ).fetchone()
        
        if not user:
            conn.close()
            return jsonify({'error': 'No se encontró un usuario con esos datos'}), 404
        
        import secrets
        token = secrets.token_urlsafe(32)
        
        from datetime import timedelta
        expires_at = (datetime.now() + timedelta(hours=1)).isoformat()
        
        recovery_id = str(uuid.uuid4())[:12]
        cur.execute(
            """INSERT INTO pin_recovery (id, phone, email, token, expires_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (recovery_id, phone_normalized, email, token, expires_at, datetime.now().isoformat())
        )
        conn.commit()
        conn.close()
        
        recovery_link = f"{request.scheme}://{request.host}/recover-pin?token={token}"
        
        return jsonify({
            'success': True,
            'message': 'Link de recuperación generado. Revisa tu correo.',
            'recovery_link': recovery_link
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/orders/<order_id>/confirm', methods=['PUT'])
@require_auth
@require_active_license
def confirm_order(order_id):
    """Confirma un pedido y calcula comisión automáticamente"""
    try:
        data = request.json or {}
        notes = data.get('notes', '')
        new_status = data.get('status', 'confirmed')  # Puede ser 'confirmed' o 'paid'
        
        if new_status not in ['confirmed', 'paid']:
            return jsonify({'error': 'Estado inválido. Debe ser "confirmed" o "paid"'}), 400
        
        company_id = request.current_user['company_id']
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar que el pedido existe y pertenece a la compañía
        order = cur.execute("""
            SELECT * FROM orders WHERE id=? AND company_id=?
        """, (order_id, company_id)).fetchone()
        
        if not order:
            conn.close()
            return jsonify({'error': 'Pedido no encontrado'}), 404
        
        # Obtener información de la orden
        order_amount = float(order['total_amount'] or 0)
        order_currency = order.get('currency') or 'USD'
        creator_phone = order.get('creator_phone')
        
        # Obtener configuración de comisión de la licencia activa
        license = cur.execute("""
            SELECT license_type, currency, commission_percentage, commission_fixed
            FROM licenses 
            WHERE company_id=? AND is_active=1
            ORDER BY created_at DESC LIMIT 1
        """, (company_id,)).fetchone()
        
        commission_total = 0.0
        commission_id = None
        
        if license and order_amount > 0:
            # Calcular comisión
            percentage = license['commission_percentage'] or 0.0
            fixed = license['commission_fixed'] or 0.0
            
            # Si hay conversión de moneda (simplificado - asumir misma moneda por ahora)
            commission_percentage_amount = (order_amount * percentage) / 100
            commission_total = commission_percentage_amount + fixed
            
            # Solo calcular si es mayor que el mínimo
            min_order = get_license_config(license['license_type']).get('minimum_order', 0)
            if order_amount >= min_order:
                # Crear registro de comisión
                commission_id = str(uuid.uuid4())[:12]
                now = datetime.now().isoformat()
                
                cur.execute("""
                    INSERT INTO commissions (
                        id, company_id, order_id, seller_phone, order_amount,
                        commission_percentage, commission_fixed, commission_total,
                        currency, calculated_at, status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
                """, (
                    commission_id, company_id, order_id, creator_phone,
                    order_amount, percentage, fixed, commission_total,
                    order_currency, now
                ))
        
        # Actualizar estado del pedido
        now = datetime.now().isoformat()
        
        if new_status == 'confirmed':
            update_query = """
                UPDATE orders 
                SET status='confirmed', confirmed_at=?, notes=?,
                    commission_applied=?, commission_amount=?, commission_id=?
                WHERE id=?
            """
            cur.execute(update_query, (
                now, notes, 1 if commission_id else 0,
                commission_total, commission_id, order_id
            ))
        elif new_status == 'paid':
            update_query = """
                UPDATE orders 
                SET status='paid', confirmed_at=COALESCE(confirmed_at, ?), paid_at=?, notes=?,
                    commission_applied=?, commission_amount=?, commission_id=?
                WHERE id=?
            """
            cur.execute(update_query, (
                now, now, notes, 1 if commission_id else 0,
                commission_total, commission_id, order_id
            ))
        
        conn.commit()
        conn.close()
        
        status_message = 'confirmado' if new_status == 'confirmed' else 'marcado como pagado'
        
        response = {
            'success': True,
            'message': f'Pedido {status_message}',
            'commission': {
                'amount': commission_total,
                'status': 'pending' if commission_id else 'none'
            } if commission_id else None
        }
        
        return jsonify(response)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== COMMISSIONS ENDPOINTS ====================

@app.route('/api/commissions', methods=['GET'])
@require_auth
@require_active_license
def get_commissions():
    """Obtener comisiones de la compañía"""
    try:
        company_id = request.current_user['company_id']
        status_filter = request.args.get('status', 'all')  # all, pending, paid
        
        conn = get_db()
        cur = conn.cursor()
        
        query = """
            SELECT c.*, o.customer_name, o.created_at as order_date, o.status as order_status
            FROM commissions c
            JOIN orders o ON c.order_id = o.id
            WHERE c.company_id=?
        """
        params = [company_id]
        
        if status_filter != 'all':
            query += " AND c.status=?"
            params.append(status_filter)
        
        query += " ORDER BY c.calculated_at DESC"
        
        commissions = cur.execute(query, params).fetchall()
        conn.close()
        
        return jsonify({
            'success': True,
            'commissions': [dict(c) for c in commissions]
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/commissions/<commission_id>/pay', methods=['PUT'])
@require_auth
@require_active_license
def mark_commission_paid(commission_id):
    """Marcar comisión como pagada"""
    try:
        company_id = request.current_user['company_id']
        data = request.json or {}
        notes = data.get('notes', '')
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar que la comisión pertenece a la compañía
        commission = cur.execute("""
            SELECT id FROM commissions 
            WHERE id=? AND company_id=?
        """, (commission_id, company_id)).fetchone()
        
        if not commission:
            conn.close()
            return jsonify({'error': 'Comisión no encontrada'}), 404
        
        # Marcar como pagada
        now = datetime.now().isoformat()
        cur.execute("""
            UPDATE commissions 
            SET status='paid', paid_at=?, notes=?
            WHERE id=?
        """, (now, notes, commission_id))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'success': True,
            'message': 'Comisión marcada como pagada'
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/commissions/stats', methods=['GET'])
@require_auth
@require_active_license
def get_commission_stats():
    """Obtener estadísticas de comisiones"""
    try:
        company_id = request.current_user['company_id']
        
        conn = get_db()
        cur = conn.cursor()
        
        # Total pendiente
        pending = cur.execute("""
            SELECT COALESCE(SUM(commission_total), 0) as total
            FROM commissions
            WHERE company_id=? AND status='pending'
        """, (company_id,)).fetchone()
        
        # Total pagado
        paid = cur.execute("""
            SELECT COALESCE(SUM(commission_total), 0) as total
            FROM commissions
            WHERE company_id=? AND status='paid'
        """, (company_id,)).fetchone()
        
        # Total general
        total = cur.execute("""
            SELECT COALESCE(SUM(commission_total), 0) as total
            FROM commissions
            WHERE company_id=?
        """, (company_id,)).fetchone()
        
        # Cantidad de comisiones
        count_pending = cur.execute("""
            SELECT COUNT(*) as count
            FROM commissions
            WHERE company_id=? AND status='pending'
        """, (company_id,)).fetchone()
        
        count_paid = cur.execute("""
            SELECT COUNT(*) as count
            FROM commissions
            WHERE company_id=? AND status='paid'
        """, (company_id,)).fetchone()
        
        conn.close()
        
        return jsonify({
            'success': True,
            'stats': {
                'pending_total': float(pending['total']) if pending else 0.0,
                'paid_total': float(paid['total']) if paid else 0.0,
                'total': float(total['total']) if total else 0.0,
                'pending_count': count_pending['count'] if count_pending else 0,
                'paid_count': count_paid['count'] if count_paid else 0
            }
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== END COMMISSIONS ENDPOINTS ====================

# ==================== LICENSE MANAGEMENT ====================

def suspend_expired_licenses():
    """
    Job que verifica y suspende compañías con licencias vencidas
    Se ejecuta cada hora o diariamente (llamar desde cron o scheduler)
    """
    conn = get_db()
    cur = conn.cursor()
    now = datetime.now().isoformat()
    
    # Buscar licencias expiradas activas
    expired_licenses = cur.execute("""
        SELECT l.id, l.company_id, l.expires_at, c.name as company_name
        FROM licenses l
        JOIN company c ON l.company_id = c.id
        WHERE l.expires_at < ? 
        AND l.is_active = 1
        AND c.status = 'active'
    """, (now,)).fetchall()
    
    suspended_count = 0
    
    for license in expired_licenses:
        # Suspender compañía
        cur.execute("""
            UPDATE company
            SET status = 'suspended'
            WHERE id = ?
        """, (license['company_id'],))
        
        # Desactivar licencia
        cur.execute("""
            UPDATE licenses
            SET is_active = 0, payment_status = 'expired'
            WHERE id = ?
        """, (license['id'],))
        
        # Registrar en historial
        history_id = str(uuid.uuid4())[:12]
        cur.execute("""
            INSERT INTO license_history (
                id, company_id, license_id, action, reason, performed_by, created_at
            ) VALUES (?, ?, ?, 'suspended', 'License expired', 'system', ?)
        """, (history_id, license['company_id'], license['id'], now))
        
        suspended_count += 1
        
        # TODO: Enviar notificación al admin de la compañía
        # send_suspension_notification(license['company_id'], license['expires_at'])
    
    conn.commit()
    conn.close()
    
    print(f"✅ Suspended {suspended_count} expired licenses")
    return suspended_count

@app.route('/api/admin/suspend-expired', methods=['POST'])
def admin_suspend_expired():
    """Endpoint administrativo para ejecutar suspensión de licencias expiradas"""
    try:
        # Proteger con clave admin o token especial
        admin_key = request.headers.get('X-Admin-Key') or request.json.get('admin_key')
        expected_key = os.getenv('ADMIN_SUSPENSION_KEY', 'change-me-in-production')
        
        if admin_key != expected_key:
            return jsonify({'error': 'Unauthorized'}), 401
        
        suspended_count = suspend_expired_licenses()
        
        return jsonify({
            'success': True,
            'message': f'Suspended {suspended_count} expired licenses'
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== END LICENSE MANAGEMENT ====================

# Template HTML para la galería
GALLERY_TEMPLATE = """
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Productos Disponibles - Shopper App</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #FFCE32 0%, #FFD700 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 600px;
            margin: 0 auto;
            background: white;
            border-radius: 20px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        
        .header {
            background: linear-gradient(135deg, #1D63FF 0%, #0B4FCC 100%);
            color: white;
            padding: 30px 20px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 24px;
            margin-bottom: 10px;
        }
        
        .header p {
            opacity: 0.9;
            font-size: 14px;
        }
        
        .products-container {
            padding: 20px;
            max-height: 60vh;
            overflow-y: auto;
        }
        
        .product-card {
            background: white;
            border: 2px solid #e9ecef;
            border-radius: 15px;
            padding: 15px;
            margin-bottom: 15px;
            transition: all 0.3s ease;
        }
        
        .product-card.selected {
            border-color: #1D63FF;
            background: #f0f4ff;
        }
        
        .product-card img {
            width: 100%;
            height: 200px;
            object-fit: cover;
            border-radius: 10px;
            margin-bottom: 15px;
        }
        
        .product-info {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
        }
        
        .product-price {
            font-size: 24px;
            font-weight: bold;
            color: #28a745;
        }
        
        .product-category {
            font-size: 14px;
            color: #666;
        }
        
        .checkbox-container {
            display: flex;
            align-items: center;
            margin-top: 10px;
        }
        
        .checkbox-container input[type="checkbox"] {
            width: 24px;
            height: 24px;
            margin-right: 10px;
            accent-color: #1D63FF;
            cursor: pointer;
        }
        
        .actions {
            padding: 20px;
            border-top: 1px solid #e9ecef;
            background: #f8f9fa;
        }
        
        .customer-input {
            margin-bottom: 15px;
        }
        
        .customer-input label {
            display: block;
            font-weight: 600;
            margin-bottom: 8px;
            color: #333;
        }
        
        .customer-input input {
            width: 100%;
            padding: 12px;
            border: 2px solid #e9ecef;
            border-radius: 10px;
            font-size: 16px;
        }
        
        .customer-input input:focus {
            outline: none;
            border-color: #1D63FF;
        }
        
        .order-btn {
            width: 100%;
            background: linear-gradient(135deg, #28a745 0%, #20c997 100%);
            color: white;
            border: none;
            padding: 18px;
            border-radius: 15px;
            font-size: 18px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s ease;
        }
        
        .order-btn:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 4px 15px rgba(40, 167, 69, 0.3);
        }
        
        .order-btn:disabled {
            background: #ccc;
            cursor: not-allowed;
        }
        
        .selected-count {
            text-align: center;
            color: #1D63FF;
            font-weight: bold;
            margin-bottom: 15px;
        }
        
        .empty-state {
            text-align: center;
            padding: 40px 20px;
            color: #666;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🛍️ Productos Disponibles</h1>
            <p>Selecciona los productos que te interesan</p>
        </div>
        
        <div class="products-container" id="productsContainer">
            {% if products %}
                {% for product in products %}
                <div class="product-card" data-product-id="{{ product.id }}">
                    {% if product.image %}
                    <img src="{{ product.image }}" alt="Producto {{ product.id }}">
                    {% endif %}
                    <div class="product-info">
                        <div>
                            <div class="product-price">${{ "%.2f"|format(product.finalPrice) }}</div>
                            <div class="product-category">{{ product.category }}</div>
                        </div>
                    </div>
                    <div class="checkbox-container">
                        <input type="checkbox" id="product-{{ product.id }}" onchange="toggleProduct('{{ product.id }}')">
                        <label for="product-{{ product.id }}">Quiero este producto</label>
                    </div>
                </div>
                {% endfor %}
            {% else %}
                <div class="empty-state">
                    <p>No hay productos disponibles</p>
                </div>
            {% endif %}
        </div>
        
        <div class="actions">
            <div class="selected-count" id="selectedCount">
                Selecciona productos para hacer tu pedido
            </div>
            <div class="customer-input" id="customerInput" style="display: none;">
                <label for="customerName">👤 Tu nombre (requerido):</label>
                <input type="text" id="customerName" placeholder="Ingresa tu nombre completo" required>
            </div>
            <input type="hidden" id="authenticatedUserName" value="{{ user_name }}">
            <input type="hidden" id="authenticatedUserPhone" value="{{ user_phone }}">
            <input type="hidden" id="detectedCustomerName" value="{{ customer_name }}">
            <input type="hidden" id="detectedCustomerPhone" value="{{ customer_phone }}">
            <button class="order-btn" id="orderBtn" onclick="sendOrder()" disabled>
                📤 Enviar Pedido por WhatsApp
            </button>
        </div>
    </div>
    
    <script>
        const shareId = '{{ share_id }}';
        const adminNumber = '{{ admin_number }}';
        const serverUserName = '{{ user_name }}';
        let selectedProducts = new Set();
        
        // Intentar obtener nombre del cliente desde múltiples fuentes
        function getCustomerName() {
            // 1. Usuario autenticado (si es el mismo que creó el share)
            const serverUserName = document.getElementById('authenticatedUserName').value.trim();
            if (serverUserName) {
                return serverUserName;
            }
            
            // 2. Cliente detectado por el servidor (por teléfono en URL)
            const detectedName = document.getElementById('detectedCustomerName').value.trim();
            if (detectedName) {
                return detectedName;
            }
            
            // 3. Desde localStorage (si el cliente ya hizo un pedido antes)
            try {
                const customerData = JSON.parse(localStorage.getItem('customer_data') || 'null');
                if (customerData && customerData.name) {
                    return customerData.name;
                }
                // Si no hay nombre pero hay teléfono, usar teléfono
                if (customerData && customerData.phone) {
                    return customerData.phone;
                }
            } catch (e) {
                console.log('No customer data in localStorage');
            }
            
            // 4. Intentar desde localStorage del usuario autenticado
            try {
                const userData = JSON.parse(localStorage.getItem('user_data') || 'null');
                if (userData && userData.name) {
                    return userData.name;
                }
                if (userData && userData.phone) {
                    return userData.phone;
                }
            } catch (e) {
                console.log('No user data in localStorage');
            }
            
            // 5. Si no hay nombre, intentar usar teléfono detectado
            const detectedPhone = document.getElementById('detectedCustomerPhone').value.trim();
            if (detectedPhone) {
                // Normalizar teléfono (solo dígitos)
                const phoneNormalized = detectedPhone.replace(/\D/g, '');
                if (phoneNormalized) {
                    return phoneNormalized;
                }
                return detectedPhone;
            }
            
            return null;
        }
        
        // Función legacy para compatibilidad
        function getAuthenticatedUserName() {
            return getCustomerName();
        }
        
        // Verificar si hay usuario autenticado
        const authenticatedUserName = getAuthenticatedUserName();
        const isAuthenticated = !!authenticatedUserName || !!localStorage.getItem('auth_token');
        
        function toggleProduct(productId) {
            const checkbox = document.getElementById('product-' + productId);
            const card = checkbox.closest('.product-card');
            
            if (checkbox.checked) {
                selectedProducts.add(productId);
                card.classList.add('selected');
            } else {
                selectedProducts.delete(productId);
                card.classList.remove('selected');
            }
            
            updateUI();
        }
        
        function updateUI() {
            const count = selectedProducts.size;
            const orderBtn = document.getElementById('orderBtn');
            const selectedCount = document.getElementById('selectedCount');
            const customerInput = document.getElementById('customerInput');
            const customerName = getCustomerName();
            
            if (count > 0) {
                orderBtn.disabled = false;
                // Solo mostrar input de nombre si NO se detectó el nombre del cliente
                if (customerName) {
                    customerInput.style.display = 'none';
                    selectedCount.textContent = count + ' producto(s) seleccionado(s) - Ordenará: ' + customerName;
                } else {
                    customerInput.style.display = 'block';
                    selectedCount.textContent = count + ' producto(s) seleccionado(s)';
                }
            } else {
                orderBtn.disabled = true;
                selectedCount.textContent = 'Selecciona productos para hacer tu pedido';
                customerInput.style.display = 'none';
            }
        }
        
        async function sendOrder() {
            if (selectedProducts.size === 0) {
                alert('Por favor selecciona al menos un producto');
                return;
            }
            
            // Obtener nombre: múltiples fuentes en orden de prioridad
            const detectedName = getCustomerName();
            const inputName = document.getElementById('customerName').value.trim();
            let finalName = detectedName || inputName;
            
            // Si no hay nombre, intentar usar teléfono como fallback
            if (!finalName) {
                const customerPhone = document.getElementById('detectedCustomerPhone').value.trim();
                if (customerPhone) {
                    // Normalizar teléfono (solo dígitos)
                    const phoneNormalized = customerPhone.replace(/\D/g, '');
                    finalName = phoneNormalized || customerPhone;
                } else {
                    // Si no hay nombre ni teléfono, pedir nombre
                    alert('Por favor ingresa tu nombre o teléfono');
                    document.getElementById('customerName').focus();
                    return;
                }
            }
            
            // Guardar en localStorage para futuras visitas
            if (finalName) {
                try {
                    const customerPhone = document.getElementById('detectedCustomerPhone').value.trim();
                    const customerData = {
                        name: finalName,
                        phone: customerPhone,
                        last_order: new Date().toISOString()
                    };
                    localStorage.setItem('customer_data', JSON.stringify(customerData));
                } catch (e) {
                    console.log('No se pudo guardar en localStorage');
                }
            }
            
            const orderBtn = document.getElementById('orderBtn');
            orderBtn.disabled = true;
            orderBtn.textContent = '⏳ Enviando...';
            
            try {
                // Obtener token JWT si está disponible para incluirlo en la request
                const authToken = localStorage.getItem('auth_token');
                const headers = {
                    'Content-Type': 'application/json'
                };
                if (authToken) {
                    headers['Authorization'] = `Bearer ${authToken}`;
                }
                
                const response = await fetch('/api/order', {
                    method: 'POST',
                    headers: headers,
                    body: JSON.stringify({
                        share_id: shareId,
                        selected_products: Array.from(selectedProducts),
                        customer_name: finalName,
                        customer_phone: document.getElementById('detectedCustomerPhone').value.trim() || ''
                    })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    if (data.whatsapp_url) {
                        // Abrir WhatsApp Web si no se pudo enviar automáticamente
                        window.open(data.whatsapp_url, '_blank');
                        alert('¡Pedido enviado! Se abrirá WhatsApp para confirmar.');
                    } else {
                        alert('¡Pedido enviado correctamente al vendedor!');
                    }
                    
                    // Opcional: limpiar selección
                    selectedProducts.clear();
                    document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
                        cb.checked = false;
                        cb.closest('.product-card').classList.remove('selected');
                    });
                    updateUI();
                } else {
                    alert('Error: ' + (data.error || 'No se pudo enviar el pedido'));
                    orderBtn.disabled = false;
                    orderBtn.textContent = '📤 Enviar Pedido por WhatsApp';
                }
            } catch (error) {
                console.error('Error:', error);
                alert('Error al enviar el pedido. Por favor intenta de nuevo.');
                orderBtn.disabled = false;
                orderBtn.textContent = '📤 Enviar Pedido por WhatsApp';
            }
        }
    </script>
</body>
</html>
"""

if __name__ == '__main__':
    port = int(os.getenv('PORT', 9000))
    host = os.getenv('HOST', '0.0.0.0')
    
    init_db()
    print(f"🚁 Shopper App - Servicio iniciado")
    print(f"📡 Escuchando en {host}:{port}")
    print(f"🌐 Link base: {SHARE_LINK_BASE}")
    print(f"📱 WhatsApp Admin: {ADMIN_WHATSAPP_NUMBER}")
    
    app.run(host=host, port=port, debug=False)

