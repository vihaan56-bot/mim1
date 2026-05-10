const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf-8');

const landingScreen = `<!-- LANDING SCREEN -->
    <section id="screen-landing" class="screen active">
      <div class="screen-inner">
        <div class="landing-content">
          <div class="brand-anim-container">
            <span class="word"><span class="letter">M</span><span class="rest">aid</span></span>
            <span class="word"><span class="letter">I</span><span class="rest">n</span></span>
            <span class="word"><span class="letter">M</span><span class="rest">inutes</span></span>
          </div>
          <div class="landing-about">
            <h2>Spotless home, effortlessly.</h2>
            <p>Welcome to Maid in Minutes. We connect you with top-rated, professional maids in your area. Enjoy a clean and comfortable home without the hassle.</p>
          </div>
          <div class="landing-actions">
            <button class="btn btn-primary full-width shadow" onclick="navigate('screen-login')">Start for Free</button>
            <div class="login-links" style="justify-content: center;">
              <a href="#" onclick="navigate('screen-login')">Already have an account? Login</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- LOGIN SCREEN -->
    <section id="screen-login" class="screen">`;

html = html.replace(/<section id="screen-login" class="screen active">/, landingScreen);
html = html.replace(/<section id="([^"]+)" class="screen">/g, '<section id="$1" class="screen">\n      <div class="screen-inner">');
html = html.replace(/<\/section>/g, '      </div>\n    </section>');

fs.writeFileSync('index.html', html);
console.log('HTML updated successfully');
