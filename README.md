 Ejecutar al mismo con las dos terminales corriendo al mismo tiempo 

```bash
cd backend
python -m venv venv
 venv\Scripts\activate
pip install -r requirements.txt

python seed_roles.py  ++ ESTE COMANDO SE USAR PARA CREAR USUARIOS DESDE LA TERMINAL 

python seed_roles.py

python -c "import secrets; print(secrets.token_hex(32))" ** en este caso es para la secret key 

uvicorn main:app --reload 



cd appm 

npm install 

npm install docx-preview

npx expo start 


La base de datos se debe llamar Victoria 
```

 LINKK 


 appm 
 cd C:\Users\HUAWEY\Downloads\VICTORIA-FINALL-DEFINITIVO-main\VICTORIA-FINALL-DEFINITIVO-main\appm

 cloudflared tunnel --protocol http2 --url http://localhost:8082

 backend 
 cd C:\Users\HUAWEY\Downloads\VICTORIA-FINALL-DEFINITIVO-main\VICTORIA-FINALL-DEFINITIVO-main\backend

 uvicorn main:app --reload --host 0.0.0.0 --port 8000