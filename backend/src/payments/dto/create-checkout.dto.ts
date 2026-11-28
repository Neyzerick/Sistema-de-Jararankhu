import { ArrayMaxSize, IsArray, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateCheckoutDto {
  @IsUUID()
  stayId: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  stayMemberIds: string[];
}

export class RefreshCheckoutDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40000)
  checkoutToken: string;
}
