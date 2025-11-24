import pygame
import sys
import numpy as np
import math

try:
    from policy import VictorIA
except Exception as e:
    print("Error importando VictorIA desde policy.py:", e)
    raise

# Configuración del tablero
ROWS, COLS = 6, 7
SQUARE = 100
RADIUS = int(SQUARE/2 - 8)
WIDTH = COLS * SQUARE
HEIGHT = (ROWS + 1) * SQUARE + 120
SIZE = (WIDTH, HEIGHT)

# Paleta de colores profesional (Material Design + Custom)
BG_DARK = (18, 18, 24)
BG_CARD = (28, 28, 35)
BOARD_PRIMARY = (30, 39, 73)
BOARD_SECONDARY = (42, 54, 99)
ACCENT_BLUE = (79, 172, 254)
ACCENT_CYAN = (130, 220, 255)
RED_PLAYER = (244, 67, 54)
RED_GLOW = (255, 138, 128)
YELLOW_PLAYER = (255, 214, 0)
YELLOW_GLOW = (255, 241, 118)
WHITE = (255, 255, 255)
TEXT_SECONDARY = (176, 190, 197)
SUCCESS = (76, 175, 80)
SHADOW = (0, 0, 0, 100)

class Particle:
    def __init__(self, x, y, color):
        self.x = x
        self.y = y
        self.vx = np.random.uniform(-3, 3)
        self.vy = np.random.uniform(-6, -2)
        self.color = color
        self.life = 60
        self.size = np.random.uniform(4, 8)
    
    def update(self):
        self.x += self.vx
        self.y += self.vy
        self.vy += 0.3
        self.life -= 1
        self.size *= 0.95
    
    def draw(self, screen):
        alpha = int(255 * (self.life / 60))
        s = pygame.Surface((int(self.size * 2), int(self.size * 2)), pygame.SRCALPHA)
        color = (*self.color[:3], alpha)
        pygame.draw.circle(s, color, (int(self.size), int(self.size)), int(self.size))
        screen.blit(s, (int(self.x - self.size), int(self.y - self.size)))

class AnimatedPiece:
    def __init__(self, col, target_row, player):
        self.col = col
        self.current_y = 0
        self.target_y = SQUARE + target_row * SQUARE + SQUARE // 2
        self.player = player
        self.velocity = 0
        self.finished = False
        self.bounce = 0
    
    def update(self):
        if not self.finished:
            self.velocity += 1.2
            self.current_y += self.velocity
            
            if self.current_y >= self.target_y:
                self.current_y = self.target_y
                self.bounce = abs(self.velocity) * 0.3
                self.velocity = -self.bounce
                
                if self.bounce < 1:
                    self.finished = True
    
    def draw(self, screen):
        x = self.col * SQUARE + SQUARE // 2
        color = RED_PLAYER if self.player == -1 else YELLOW_PLAYER
        glow = RED_GLOW if self.player == -1 else YELLOW_GLOW
        
        # Glow effect
        for i in range(3):
            s = pygame.Surface((RADIUS * 3, RADIUS * 3), pygame.SRCALPHA)
            alpha = 30 - i * 10
            pygame.draw.circle(s, (*glow, alpha), (RADIUS * 1.5, RADIUS * 1.5), RADIUS + 10 - i * 3)
            screen.blit(s, (x - RADIUS * 1.5, self.current_y - RADIUS * 1.5))
        
        # Main piece
        pygame.draw.circle(screen, color, (x, int(self.current_y)), RADIUS)
        
        # Highlight
        pygame.draw.circle(screen, (255, 255, 255, 180), 
                         (x - RADIUS//3, int(self.current_y) - RADIUS//3), RADIUS//4)

class Button:
    def __init__(self, x, y, width, height, text, primary_color, icon=None):
        self.rect = pygame.Rect(x, y, width, height)
        self.text = text
        self.primary_color = primary_color
        self.icon = icon
        self.hover = 0
        self.press = 0
        self.enabled = True
    
    def update(self, mouse_pos, mouse_pressed):
        is_hovered = self.rect.collidepoint(mouse_pos) and self.enabled
        target_hover = 1.0 if is_hovered else 0.0
        self.hover += (target_hover - self.hover) * 0.2
        
        if mouse_pressed and is_hovered:
            self.press = 1.0
        self.press *= 0.7
    
    def draw(self, screen, font):
        offset = int(self.press * 3)
        rect = self.rect.move(offset, offset)
        
        # Shadow
        shadow_surf = pygame.Surface((rect.width + 10, rect.height + 10), pygame.SRCALPHA)
        pygame.draw.rect(shadow_surf, (*BG_DARK, 100), shadow_surf.get_rect(), border_radius=12)
        screen.blit(shadow_surf, (rect.x - 5 + 2, rect.y - 5 + 4))
        
        # Button background
        color_mult = 1 + self.hover * 0.2
        btn_color = tuple(min(255, int(c * color_mult)) for c in self.primary_color)
        pygame.draw.rect(screen, btn_color, rect, border_radius=12)
        
        # Glow on hover
        if self.hover > 0.1:
            glow_surf = pygame.Surface((rect.width + 20, rect.height + 20), pygame.SRCALPHA)
            alpha = int(self.hover * 40)
            pygame.draw.rect(glow_surf, (*self.primary_color, alpha), 
                           glow_surf.get_rect(), border_radius=15)
            screen.blit(glow_surf, (rect.x - 10, rect.y - 10))
        
        # Text
        alpha = 255 if self.enabled else 100
        text_surf = font.render(self.text, True, (*WHITE[:3], alpha))
        text_rect = text_surf.get_rect(center=rect.center)
        screen.blit(text_surf, text_rect)
    
    def is_clicked(self, pos):
        return self.rect.collidepoint(pos) and self.enabled

class Connect4Game:
    def __init__(self):
        pygame.init()
        self.screen = pygame.display.set_mode(SIZE, pygame.DOUBLEBUF | pygame.HWSURFACE)
        pygame.display.set_caption("Connect 4 - VictorIA Edition")
        self.clock = pygame.time.Clock()
        
        # Fuentes con suavizado
        self.font_title = pygame.font.SysFont('Segoe UI', 72, bold=True)
        self.font_large = pygame.font.SysFont('Segoe UI', 42, bold=True)
        self.font_medium = pygame.font.SysFont('Segoe UI', 32)
        self.font_small = pygame.font.SysFont('Segoe UI', 20)
        
        self.state = "MENU"
        self.board = np.zeros((ROWS, COLS), dtype=int)
        self.human_player = None
        self.ai_player = None
        self.ai = None
        self.winner = 0
        self.game_over = False
        
        self.animated_piece = None
        self.particles = []
        self.column_hover = -1
        self.setup_buttons()
        
        self.fade_alpha = 0
        self.transition = False
        
    def setup_buttons(self):
        center_x = WIDTH // 2
        
        # Menu buttons
        self.btn_red = Button(center_x - 300, HEIGHT//2, 250, 70, 
                              "JUGAR PRIMERO", RED_PLAYER)
        self.btn_yellow = Button(center_x + 50, HEIGHT//2, 250, 70,
                                "JUGAR SEGUNDO", YELLOW_PLAYER)
        
        # Game buttons
        btn_y = HEIGHT - 90
        self.btn_restart = Button(WIDTH//2 - 230, btn_y, 140, 50,
                                  "REINICIAR", ACCENT_BLUE)
        self.btn_menu = Button(WIDTH//2 - 70, btn_y, 140, 50,
                              "MENÚ", BG_CARD)
        self.btn_quit = Button(WIDTH//2 + 90, btn_y, 140, 50,
                              "SALIR", (200, 50, 50))
    
    def reset_game(self):
        self.board = np.zeros((ROWS, COLS), dtype=int)
        self.winner = 0
        self.game_over = False
        self.animated_piece = None
        self.particles = []
        print("\n" + "="*50)
        print("NUEVA PARTIDA INICIADA")
        print("="*50)
        if self.ai:
            self.ai.mount()
    
    def draw_gradient_bg(self):
        for y in range(HEIGHT):
            ratio = y / HEIGHT
            color = tuple(int(BG_DARK[i] + (BG_CARD[i] - BG_DARK[i]) * ratio) for i in range(3))
            pygame.draw.line(self.screen, color, (0, y), (WIDTH, y))
    
    def draw_menu(self):
        self.draw_gradient_bg()
        
        # Animated title
        time = pygame.time.get_ticks() / 1000
        title_y = HEIGHT // 3 + math.sin(time * 2) * 5
        
        # Title shadow
        title = self.font_title.render("CONNECT 4", True, BG_DARK)
        title_rect = title.get_rect(center=(WIDTH//2 + 3, title_y + 3))
        self.screen.blit(title, title_rect)
        
        # Main title with gradient effect
        title = self.font_title.render("CONNECT 4", True, ACCENT_CYAN)
        title_rect = title.get_rect(center=(WIDTH//2, title_y))
        self.screen.blit(title, title_rect)
        
        # Subtitle
        subtitle = self.font_medium.render("Powered by VictorIA", True, TEXT_SECONDARY)
        subtitle_rect = subtitle.get_rect(center=(WIDTH//2, title_y + 60))
        self.screen.blit(subtitle, subtitle_rect)
        
        # Instructions
        inst = self.font_small.render("Selecciona quién comienza la partida", True, TEXT_SECONDARY)
        inst_rect = inst.get_rect(center=(WIDTH//2, HEIGHT//2 - 50))
        self.screen.blit(inst, inst_rect)
        
        # Update and draw buttons
        mouse_pos = pygame.mouse.get_pos()
        mouse_pressed = pygame.mouse.get_pressed()[0]
        
        self.btn_red.update(mouse_pos, mouse_pressed)
        self.btn_yellow.update(mouse_pos, mouse_pressed)
        
        self.btn_red.draw(self.screen, self.font_medium)
        self.btn_yellow.draw(self.screen, self.font_medium)
        
        # Footer with animated dots
        dots = "." * (int(time * 2) % 4)
        footer = self.font_small.render(f"Conecta 4 fichas para ganar{dots}", True, TEXT_SECONDARY)
        footer_rect = footer.get_rect(center=(WIDTH//2, HEIGHT - 30))
        self.screen.blit(footer, footer_rect)
    
    def draw_board(self):
        self.draw_gradient_bg()
        
        # Status panel with glass effect
        panel_rect = pygame.Rect(20, 20, WIDTH - 40, 80)
        s = pygame.Surface((panel_rect.width, panel_rect.height), pygame.SRCALPHA)
        pygame.draw.rect(s, (*BG_CARD, 200), s.get_rect(), border_radius=15)
        self.screen.blit(s, panel_rect)
        
        # Status text
        if not self.game_over:
            current = self.current_player()
            if current == self.human_player:
                if self.animated_piece:
                    status = "PROCESANDO..."
                else:
                    status = "TU TURNO"
                color = RED_PLAYER if self.human_player == -1 else YELLOW_PLAYER
            else:
                status = "IA PENSANDO..."
                color = ACCENT_CYAN
        else:
            if self.winner == self.human_player:
                status = "VICTORIA!"
                color = SUCCESS
            elif self.winner == self.ai_player:
                status = "IA VICTORIOSA"
                color = ACCENT_CYAN
            else:
                status = "EMPATE"
                color = TEXT_SECONDARY
        
        status_text = self.font_large.render(status, True, color)
        status_rect = status_text.get_rect(center=(WIDTH//2, 60))
        self.screen.blit(status_text, status_rect)
        
        # Board container with shadow
        board_y = 120
        board_rect = pygame.Rect(0, board_y, WIDTH, ROWS * SQUARE)
        shadow = pygame.Surface((WIDTH, ROWS * SQUARE + 20), pygame.SRCALPHA)
        pygame.draw.rect(shadow, (*BG_DARK, 80), (5, 5, WIDTH - 10, ROWS * SQUARE))
        self.screen.blit(shadow, (0, board_y))
        
        # Draw board with gradient
        for c in range(COLS):
            for r in range(ROWS):
                x = c * SQUARE
                y = board_y + r * SQUARE
                
                # Gradient cell
                color = BOARD_PRIMARY if (c + r) % 2 == 0 else BOARD_SECONDARY
                pygame.draw.rect(self.screen, color, (x, y, SQUARE, SQUARE))
                
                # Hole
                pygame.draw.circle(self.screen, BG_DARK,
                                 (x + SQUARE//2, y + SQUARE//2), RADIUS)
                
                # Hole border glow
                if self.column_hover == c and r == 0 and not self.game_over:
                    pygame.draw.circle(self.screen, ACCENT_CYAN,
                                     (x + SQUARE//2, y + SQUARE//2), RADIUS, 2)
        
        # Draw placed pieces with glow
        for c in range(COLS):
            for r in range(ROWS):
                v = self.board[r, c]
                if v == 0: continue
                
                x = c * SQUARE + SQUARE // 2
                y = board_y + r * SQUARE + SQUARE // 2
                color = RED_PLAYER if v == -1 else YELLOW_PLAYER
                glow_color = RED_GLOW if v == -1 else YELLOW_GLOW
                
                # Glow
                for i in range(3):
                    s = pygame.Surface((RADIUS * 3, RADIUS * 3), pygame.SRCALPHA)
                    alpha = 25 - i * 8
                    pygame.draw.circle(s, (*glow_color, alpha), 
                                     (RADIUS * 1.5, RADIUS * 1.5), RADIUS + 8 - i * 2)
                    self.screen.blit(s, (x - RADIUS * 1.5, y - RADIUS * 1.5))
                
                # Piece
                pygame.draw.circle(self.screen, color, (x, y), RADIUS)
                
                # Highlight
                pygame.draw.circle(self.screen, (255, 255, 255, 160),
                                 (x - RADIUS//3, y - RADIUS//3), RADIUS//4)
        
        # Draw animated piece
        if self.animated_piece:
            self.animated_piece.draw(self.screen)
        
        # Draw particles
        for p in self.particles:
            p.draw(self.screen)
        
        # Control panel
        panel_y = HEIGHT - 110
        panel = pygame.Surface((WIDTH, 110), pygame.SRCALPHA)
        pygame.draw.rect(panel, (*BG_CARD, 220), panel.get_rect())
        self.screen.blit(panel, (0, panel_y))
        
        # Player indicators - Layout horizontal limpio
        # Jugador 1 (izquierda)
        p1_circle_x = 50
        p1_text_x = 80
        p1_y = panel_y + 55
        
        color1 = RED_PLAYER if self.human_player == -1 else YELLOW_PLAYER
        glow1 = RED_GLOW if self.human_player == -1 else YELLOW_GLOW
        
        # Jugador 2 (derecha)
        p2_circle_x = WIDTH - 50
        p2_text_x = WIDTH - 80
        p2_y = panel_y + 55
        
        color2 = RED_PLAYER if self.ai_player == -1 else YELLOW_PLAYER
        glow2 = RED_GLOW if self.ai_player == -1 else YELLOW_GLOW
        
        # Animación de pulso
        time = pygame.time.get_ticks() / 1000
        pulse = (math.sin(time * 3) + 1) / 2
        
        # Dibujar indicador del jugador humano (círculo + texto)
        if (not self.game_over and self.current_player() == self.human_player and 
            not self.animated_piece):
            size = 22 + pulse * 3
            alpha = int(100 + pulse * 50)
            s = pygame.Surface((int(size * 3), int(size * 3)), pygame.SRCALPHA)
            pygame.draw.circle(s, (*glow1, alpha), (int(size * 1.5), int(size * 1.5)), int(size))
            self.screen.blit(s, (int(p1_circle_x - size * 1.5), int(p1_y - size * 1.5)))
        
        pygame.draw.circle(self.screen, color1, (p1_circle_x, p1_y), 20)
        pygame.draw.circle(self.screen, (255, 255, 255, 180), (p1_circle_x - 6, p1_y - 6), 6)
        
        p1_label = self.font_small.render("J1", True, TEXT_SECONDARY)
        self.screen.blit(p1_label, (p1_text_x, p1_y - 10))
        
        # Dibujar indicador de la IA (texto + círculo)
        p2_label = self.font_small.render("IA", True, TEXT_SECONDARY)
        label_rect = p2_label.get_rect()
        self.screen.blit(p2_label, (p2_text_x - label_rect.width, p2_y - 10))
        
        if (not self.game_over and self.current_player() == self.ai_player and 
            not self.animated_piece):
            size = 22 + pulse * 3
            alpha = int(100 + pulse * 50)
            s = pygame.Surface((int(size * 3), int(size * 3)), pygame.SRCALPHA)
            pygame.draw.circle(s, (*glow2, alpha), (int(size * 1.5), int(size * 1.5)), int(size))
            self.screen.blit(s, (int(p2_circle_x - size * 1.5), int(p2_y - size * 1.5)))
        
        pygame.draw.circle(self.screen, color2, (p2_circle_x, p2_y), 20)
        pygame.draw.circle(self.screen, (255, 255, 255, 180), (p2_circle_x - 6, p2_y - 6), 6)
        
        # Update and draw buttons
        mouse_pos = pygame.mouse.get_pos()
        mouse_pressed = pygame.mouse.get_pressed()[0]
        
        self.btn_restart.update(mouse_pos, mouse_pressed)
        self.btn_menu.update(mouse_pos, mouse_pressed)
        self.btn_quit.update(mouse_pos, mouse_pressed)
        
        self.btn_restart.draw(self.screen, self.font_small)
        self.btn_menu.draw(self.screen, self.font_small)
        self.btn_quit.draw(self.screen, self.font_small)
    
    def spawn_particles(self, col, row, color):
        x = col * SQUARE + SQUARE // 2
        y = 120 + row * SQUARE + SQUARE // 2
        for _ in range(15):
            self.particles.append(Particle(x, y, color))
    
    def get_winner(self):
        for r in range(ROWS):
            for c in range(COLS):
                p = self.board[r, c]
                if p == 0: continue
                if c+3 < COLS and all(self.board[r, c+i] == p for i in range(4)): return p
                if r+3 < ROWS and all(self.board[r+i, c] == p for i in range(4)): return p
                if r+3 < ROWS and c+3 < COLS and all(self.board[r+i, c+i] == p for i in range(4)): return p
                if r+3 < ROWS and c-3 >= 0 and all(self.board[r+i, c-i] == p for i in range(4)): return p
        return 0
    
    def valid_moves(self):
        return [c for c in range(COLS) if self.board[0, c] == 0]
    
    def find_row(self, col):
        for r in range(ROWS - 1, -1, -1):
            if self.board[r, col] == 0:
                return r
        return -1
    
    def apply_move(self, col, player):
        row = self.find_row(col)
        if row != -1:
            self.animated_piece = AnimatedPiece(col, row, player)
            # Registro en consola
            player_name = "JUGADOR" if player == self.human_player else "IA"
            color_name = "ROJO" if player == -1 else "AMARILLO"
            print(f"[{color_name}] {player_name} - Columna: {col+1}, Fila: {row+1}")
            return row
        return -1
    
    def current_player(self):
        return -1 if (self.board == -1).sum() == (self.board == 1).sum() else 1
    
    def check_game_over(self):
        self.winner = self.get_winner()
        if self.winner != 0 or not self.valid_moves():
            self.game_over = True
            print("\n" + "="*50)
            if self.winner == self.human_player:
                print("RESULTADO: VICTORIA DEL JUGADOR")
            elif self.winner == self.ai_player:
                print("RESULTADO: VICTORIA DE LA IA")
            else:
                print("RESULTADO: EMPATE")
            print("="*50 + "\n")
            return True
        return False
    
    def run(self):
        running = True
        ai_delay = 0
        
        while running:
            dt = self.clock.tick(60) / 1000.0
            mouse_pos = pygame.mouse.get_pos()
            
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                
                if event.type == pygame.MOUSEBUTTONDOWN:
                    if self.state == "MENU":
                        if self.btn_red.is_clicked(mouse_pos):
                            self.human_player = -1
                            self.ai_player = 1
                            self.ai = VictorIA()
                            self.ai.mount()
                            self.state = "PLAYING"
                            print("\n" + "="*50)
                            print("NUEVA PARTIDA")
                            print("   Jugador: ROJO (Turno 1)")
                            print("   IA: AMARILLO (Turno 2)")
                            print("="*50)
                        elif self.btn_yellow.is_clicked(mouse_pos):
                            self.human_player = 1
                            self.ai_player = -1
                            self.ai = VictorIA()
                            self.ai.mount()
                            self.state = "PLAYING"
                            print("\n" + "="*50)
                            print("NUEVA PARTIDA")
                            print("   IA: ROJO (Turno 1)")
                            print("   Jugador: AMARILLO (Turno 2)")
                            print("="*50)
                    
                    elif self.state == "PLAYING":
                        if self.btn_restart.is_clicked(mouse_pos):
                            self.reset_game()
                        elif self.btn_menu.is_clicked(mouse_pos):
                            self.state = "MENU"
                            self.reset_game()
                        elif self.btn_quit.is_clicked(mouse_pos):
                            running = False
                        elif (not self.game_over and not self.animated_piece and 
                              self.current_player() == self.human_player):
                            x, y = mouse_pos
                            if 120 < y < 120 + ROWS * SQUARE:
                                col = x // SQUARE
                                if col in self.valid_moves():
                                    row = self.apply_move(col, self.human_player)
                                    if row != -1:
                                        color = RED_PLAYER if self.human_player == -1 else YELLOW_PLAYER
                                        self.spawn_particles(col, row, color)
                
                if event.type == pygame.MOUSEMOTION and self.state == "PLAYING":
                    x, y = mouse_pos
                    if 120 < y < 120 + ROWS * SQUARE and not self.game_over:
                        self.column_hover = x // SQUARE
                    else:
                        self.column_hover = -1
            
            # Update animated piece
            if self.animated_piece:
                self.animated_piece.update()
                if self.animated_piece.finished:
                    row = self.find_row(self.animated_piece.col)
                    self.board[row, self.animated_piece.col] = self.animated_piece.player
                    self.animated_piece = None
                    self.check_game_over()
            
            # Update particles
            self.particles = [p for p in self.particles if p.life > 0]
            for p in self.particles:
                p.update()
            
            # AI move
            if (self.state == "PLAYING" and not self.game_over and 
                not self.animated_piece and self.current_player() == self.ai_player):
                ai_delay += dt
                if ai_delay > 0.8:
                    mv = self.ai.act(self.board)
                    row = self.apply_move(mv, self.ai_player)
                    if row != -1:
                        color = RED_PLAYER if self.ai_player == -1 else YELLOW_PLAYER
                        self.spawn_particles(mv, row, color)
                    ai_delay = 0
            
            # Draw
            if self.state == "MENU":
                self.draw_menu()
            elif self.state == "PLAYING":
                self.draw_board()
            
            pygame.display.flip()
        
        pygame.quit()
        sys.exit()

if __name__ == "__main__":
    game = Connect4Game()
    game.run()