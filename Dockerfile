FROM nginx:alpine

COPY index.html styles.css app.js calc.js /usr/share/nginx/html/

EXPOSE 80
