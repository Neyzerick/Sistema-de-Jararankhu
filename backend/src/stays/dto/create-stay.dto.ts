import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateStayDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre o número del grupo es obligatorio' })
  clientName: string;

  @IsInt()
  @Min(1, { message: 'Debe ingresar al menos 1 persona' })
  peopleCount: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  requestedHours?: number; // Opcional (por defecto 1, cronómetro abierto)

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  memberNames?: string[];

  @IsString()
  @IsOptional()
  notes?: string;
}
