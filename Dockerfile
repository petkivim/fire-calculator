FROM nginx:alpine

COPY index.html styles.css app.js calc.js favicon.svg manifest.webmanifest robots.txt sitemap.xml /usr/share/nginx/html/

EXPOSE 80
